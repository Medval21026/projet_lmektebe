import "server-only";
import { schemaManquant } from "@/lib/supabase/erreurs";
import { supabaseServer, urlPubliqueImage } from "@/lib/supabase/server";
import { TAILLE_PAGE_ENTREPOT, totalLignes, type LigneVenteEntrepot, type VenteEntrepot } from "./entrepot-types";
import { QUANTITE_MAX, type Livre } from "./types";
import {
  NOM_CLIENT_MAX,
  PDF_TAILLE_MAX,
  arrondir,
  lirePrix,
  lireQuantite,
  telephoneValide,
  type LigneVendue,
  type ResultatPdf,
  type ResultatVenteGroupe,
  type SaisieVenteGroupe,
} from "./vente-groupe-types";
import { BUCKET_VENTES_GROUPE } from "./vente-groupe";

/*
 * Requêtes de l'espace « Entrepôt ».
 * Elles n'interrogent QUE les tables *_entrepot (et les mouvements « entrepot »
 * créés par la base) : aucune donnée de Ma librairie ou des bibliothèques
 * partenaires ne peut s'y mélanger. Dans l'entrepôt, la seule vente est la vente
 * par groupe (client + PDF au nom du client), comme dans Ma librairie.
 */

const TAILLE_LECTURE = 1000;
/** Dossier des PDF de l'entrepôt dans le bucket privé « ventes-groupe ». */
const DOSSIER_PDF = "entrepot";

/** Livres de l'entrepôt avec leur stock (du plus récent au plus ancien). */
export async function listerLivresEntrepot(): Promise<Livre[]> {
  const { data, error } = await supabaseServer()
    .from("livres_entrepot")
    .select("id, nom, type, edition, prix_vente, image_url, stock:stocks_entrepot(quantite)")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw error;
  return data.map((l) => ({
    id: l.id,
    nom: l.nom,
    type: l.type,
    edition: l.edition,
    prixVente: Number(l.prix_vente),
    imageUrl: urlPubliqueImage(l.image_url),
    stock: l.stock?.quantite ?? 0,
  }));
}

/** Toutes les lignes de vente de l'entrepôt (lecture par pages : rien n'est perdu au-delà de 1000). */
export async function lignesVentesEntrepot(): Promise<LigneVenteEntrepot[]> {
  const db = supabaseServer();
  const lignes: LigneVenteEntrepot[] = [];
  for (let debut = 0; ; debut += TAILLE_LECTURE) {
    const { data, error } = await db
      .from("details_ventes_entrepot")
      .select("vente_id, livre_id, quantite, prix_unitaire, livre:livres_entrepot(nom)")
      .order("id")
      .range(debut, debut + TAILLE_LECTURE - 1);
    if (error) throw error;
    for (const l of data) lignes.push({ venteId: l.vente_id, livreId: l.livre_id, nom: l.livre?.nom ?? "", quantite: l.quantite, prixUnitaire: Number(l.prix_unitaire) });
    if (data.length < TAILLE_LECTURE) break;
  }
  return lignes;
}

/** Historique des ventes (plus récentes d'abord), une page, avec client, PDF et détail. */
export async function listerVentesEntrepot(page: number): Promise<{ ventes: VenteEntrepot[]; total: number }> {
  const de = (page - 1) * TAILLE_PAGE_ENTREPOT;
  const { data, error, count } = await supabaseServer()
    .from("ventes_entrepot")
    .select("id, date_vente, groupe:ventes_groupe_entrepot(id, reference, nom_client, telephone_client, pdf_chemin), details:details_ventes_entrepot(livre_id, quantite, prix_unitaire, livre:livres_entrepot(nom, type))", { count: "exact" })
    .order("date_vente", { ascending: false })
    .order("id", { ascending: false })
    .range(de, de + TAILLE_PAGE_ENTREPOT - 1);
  // PGRST103 : page au-delà de la dernière -> page vide
  if (error && error.code !== "PGRST103") throw error;
  const ventes = (data ?? []).map((v) => {
    const lignes = (v.details ?? []).map((d) => {
      const prixUnitaire = Number(d.prix_unitaire);
      return { livreId: d.livre_id, nom: d.livre?.nom ?? "", type: d.livre?.type ?? "moyen", quantite: d.quantite, prixUnitaire, total: totalLignes([{ quantite: d.quantite, prixUnitaire }]) };
    }).sort((a, b) => a.nom.localeCompare(b.nom));
    const g = Array.isArray(v.groupe) ? v.groupe[0] : v.groupe;
    return {
      id: v.id, date: v.date_vente, lignes, quantite: lignes.reduce((s, l) => s + l.quantite, 0), total: totalLignes(lignes),
      groupe: g ? { id: g.id, reference: g.reference, nomClient: g.nom_client, telephone: g.telephone_client, aPdf: !!g.pdf_chemin } : null,
    };
  });
  return { ventes, total: count ?? 0 };
}

const erreur = (e: Extract<ResultatVenteGroupe, { statut: "erreur" }>): ResultatVenteGroupe => e;

/**
 * Vente par groupe de l'entrepôt : un client, plusieurs livres, UNE vente
 * (fonction SQL enregistrer_vente_groupe_entrepot, qui appelle la vente existante
 * enregistrer_vente_entrepot : tout ou rien). Le prix de la fiche ne change pas.
 */
export async function enregistrerVenteGroupeEntrepot(saisie: SaisieVenteGroupe): Promise<ResultatVenteGroupe> {
  const nomClient = String(saisie?.nomClient ?? "").replace(/\s+/g, " ").trim();
  const telephone = String(saisie?.telephone ?? "").replace(/\s+/g, " ").trim();
  if (!nomClient) return erreur({ statut: "erreur", erreur: "clientRequired" });
  if (nomClient.length > NOM_CLIENT_MAX) return erreur({ statut: "erreur", erreur: "clientTooLong" });
  if (!telephoneValide(telephone)) return erreur({ statut: "erreur", erreur: "phoneInvalid" });

  const brutes = Array.isArray(saisie?.lignes) ? saisie.lignes : [];
  if (brutes.length === 0) return erreur({ statut: "erreur", erreur: "noBooks" });
  const vus = new Set<number>();
  const lignes: { livreId: number; quantite: number; prix: number }[] = [];
  for (const l of brutes) {
    const livreId = Number(l?.livreId);
    if (!Number.isSafeInteger(livreId) || livreId < 1) return erreur({ statut: "erreur", erreur: "bookNotFound" });
    if (vus.has(livreId)) return erreur({ statut: "erreur", erreur: "duplicateBook", livreId });
    vus.add(livreId);
    const quantite = lireQuantite(l.quantite);
    if (!(quantite <= QUANTITE_MAX)) return erreur({ statut: "erreur", erreur: "quantityInvalid", livreId });
    const prix = lirePrix(l.prix);
    if (!(prix <= 9_999_999_999)) return erreur({ statut: "erreur", erreur: "priceInvalid", livreId });
    lignes.push({ livreId, quantite, prix });
  }

  // Livres de l'ENTREPÔT uniquement, et leur stock actuel
  const db = supabaseServer();
  const { data: livres, error: lecture } = await db.from("livres_entrepot").select("id, nom, type, stock:stocks_entrepot(quantite)").in("id", lignes.map((l) => l.livreId));
  if (lecture) { console.error("enregistrerVenteGroupeEntrepot :", lecture); return erreur({ statut: "erreur", erreur: "generic" }); }
  const parId = new Map((livres ?? []).map((l) => [l.id, l]));
  for (const l of lignes) {
    const livre = parId.get(l.livreId);
    if (!livre) return erreur({ statut: "erreur", erreur: "bookNotFound", livreId: l.livreId });
    const stock = livre.stock?.quantite ?? 0;
    if (l.quantite > stock) return erreur({ statut: "erreur", erreur: "stockInsufficient", livreId: l.livreId, stockActuel: stock });
  }

  const { data, error } = await db.rpc("enregistrer_vente_groupe_entrepot", {
    p_nom_client: nomClient,
    p_telephone: telephone,
    p_lignes: lignes.map((l) => ({ livre_id: l.livreId, quantite: l.quantite, prix_unitaire: l.prix })),
  });
  if (error) {
    // 23514 : stock devenu insuffisant entre la lecture et la vente -> rien n'est enregistré
    if (error.code === "23514") {
      const { data: stocks } = await db.from("stocks_entrepot").select("livre_id, quantite").in("livre_id", lignes.map((l) => l.livreId));
      const manque = lignes.find((l) => l.quantite > (stocks?.find((s) => s.livre_id === l.livreId)?.quantite ?? 0));
      const stockActuel = manque ? stocks?.find((s) => s.livre_id === manque.livreId)?.quantite ?? 0 : undefined;
      return erreur({ statut: "erreur", erreur: "stockInsufficient", livreId: manque?.livreId, stockActuel });
    }
    if (error.code === "23503") return erreur({ statut: "erreur", erreur: "bookNotFound" });
    if (schemaManquant(error)) {
      console.error("enregistrerVenteGroupeEntrepot : base de données non à jour (migration manquante) :", error);
      return erreur({ statut: "erreur", erreur: "databaseOutdated" });
    }
    console.error("enregistrerVenteGroupeEntrepot :", error);
    return erreur({ statut: "erreur", erreur: "generic" });
  }
  const r = Array.isArray(data) ? data[0] : data;
  if (!r) return erreur({ statut: "erreur", erreur: "generic" });

  const vendues: LigneVendue[] = lignes.map((l) => ({
    livreId: l.livreId, nom: parId.get(l.livreId)!.nom, type: parId.get(l.livreId)!.type, quantite: l.quantite, prixUnitaire: l.prix, total: arrondir(l.quantite * l.prix),
  }));
  return {
    statut: "succes",
    vente: { id: r.id, reference: r.reference, date: r.date_vente, nomClient, telephone: telephone || null, lignes: vendues, total: arrondir(vendues.reduce((s, l) => s + l.total, 0)) },
  };
}

/** Enregistre le PDF d'une vente par groupe de l'entrepôt (une seule fois) dans le bucket privé. */
export async function attacherPdfVenteGroupeEntrepot(id: number, fichier: unknown): Promise<ResultatPdf> {
  if (!Number.isSafeInteger(id) || id < 1) return { statut: "erreur", erreur: "notFound" };
  if (!(fichier instanceof Blob) || fichier.size === 0 || fichier.type !== "application/pdf") return { statut: "erreur", erreur: "pdfInvalid" };
  if (fichier.size > PDF_TAILLE_MAX) return { statut: "erreur", erreur: "pdfTooLarge" };
  const octets = new Uint8Array(await fichier.arrayBuffer());
  if (new TextDecoder().decode(octets.subarray(0, 5)) !== "%PDF-") return { statut: "erreur", erreur: "pdfInvalid" };

  const db = supabaseServer();
  const { data: vente, error: lecture } = await db.from("ventes_groupe_entrepot").select("reference, pdf_chemin").eq("id", id).maybeSingle();
  if (lecture) { console.error("attacherPdfVenteGroupeEntrepot :", lecture); return { statut: "erreur", erreur: "generic" }; }
  if (!vente) return { statut: "erreur", erreur: "notFound" };
  if (vente.pdf_chemin) return { statut: "erreur", erreur: "pdfAlreadySaved" };

  // Nom interne unique (référence) ; le nom du client sert au nom du fichier téléchargé.
  // upsert : un envoi précédent a pu réussir sans que le lien soit enregistré.
  const chemin = `${DOSSIER_PDF}/${vente.reference}.pdf`;
  const { error: envoi } = await db.storage.from(BUCKET_VENTES_GROUPE).upload(chemin, octets, { contentType: "application/pdf", upsert: true });
  if (envoi) { console.error("attacherPdfVenteGroupeEntrepot (stockage) :", envoi); return { statut: "erreur", erreur: "generic" }; }

  const { data: maj, error } = await db.from("ventes_groupe_entrepot")
    .update({ pdf_chemin: chemin, pdf_date: new Date().toISOString() })
    .eq("id", id).is("pdf_chemin", null).select("id");
  if (error) { console.error("attacherPdfVenteGroupeEntrepot :", error); return { statut: "erreur", erreur: "generic" }; }
  if (!maj?.length) return { statut: "erreur", erreur: "pdfAlreadySaved" };
  return { statut: "succes" };
}

/** Contenu du PDF d'une vente de l'entrepôt (lu côté serveur : le bucket est privé). */
export async function lirePdfVenteGroupeEntrepot(id: number): Promise<{ nomClient: string; date: string; contenu: Blob } | null> {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const db = supabaseServer();
  const { data: vente, error } = await db.from("ventes_groupe_entrepot").select("nom_client, date_creation, pdf_chemin").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!vente?.pdf_chemin) return null;
  const { data: contenu, error: telechargement } = await db.storage.from(BUCKET_VENTES_GROUPE).download(vente.pdf_chemin);
  if (telechargement) throw telechargement;
  return { nomClient: vente.nom_client, date: vente.date_creation, contenu };
}
