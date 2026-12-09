import "server-only";
import { schemaManquant } from "@/lib/supabase/erreurs";
import { supabaseServer } from "@/lib/supabase/server";
import { QUANTITE_MAX } from "./types";
import {
  NOM_CLIENT_MAX,
  PDF_TAILLE_MAX,
  arrondir,
  lirePrix,
  lireQuantite,
  telephoneValide,
  type DocumentVenteGroupe,
  type LigneVendue,
  type ResultatPdf,
  type ResultatVenteGroupe,
  type SaisieVenteGroupe,
  type ResultatRetrait,
} from "./vente-groupe-types";

/*
 * Vente par groupe de « Ma librairie ». Pas de second système de vente :
 * enregistrer_vente_groupe_librairie appelle la vente existante
 * (enregistrer_vente_librairie) : une vente, une ligne par livre, stock déduit
 * par les mouvements de sortie, tout annulé si un stock manque. Le prix de la
 * fiche du livre n'est jamais modifié. Les PDF vont dans le bucket privé
 * « ventes-groupe » (lus uniquement côté serveur).
 */

export const BUCKET_VENTES_GROUPE = "ventes-groupe";

const erreur = (e: Extract<ResultatVenteGroupe, { statut: "erreur" }>): ResultatVenteGroupe => e;

export async function enregistrerVenteGroupe(saisie: SaisieVenteGroupe): Promise<ResultatVenteGroupe> {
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

  // Livres de Ma librairie (hors réservés aux clients) et stock actuel
  const db = supabaseServer();
  const { data: livres, error: lecture } = await db
    .from("livres_librairie")
    .select("id, nom, reserve_client, stock:stocks_librairie(quantite)")
    .in("id", lignes.map((l) => l.livreId));
  if (lecture) { console.error("enregistrerVenteGroupe :", lecture); return erreur({ statut: "erreur", erreur: "generic" }); }
  const parId = new Map((livres ?? []).map((l) => [l.id, l]));
  for (const l of lignes) {
    const livre = parId.get(l.livreId);
    if (!livre || livre.reserve_client) return erreur({ statut: "erreur", erreur: "bookNotFound", livreId: l.livreId });
    const stock = livre.stock?.quantite ?? 0;
    if (l.quantite > stock) return erreur({ statut: "erreur", erreur: "stockInsufficient", livreId: l.livreId, stockActuel: stock });
  }

  const { data, error } = await db.rpc("enregistrer_vente_groupe_librairie", {
    p_nom_client: nomClient,
    p_telephone: telephone,
    p_lignes: lignes.map((l) => ({ livre_id: l.livreId, quantite: l.quantite, prix_unitaire: l.prix })),
  });
  if (error) {
    // 23514 : stock devenu insuffisant entre la lecture et la vente -> rien n'est enregistré
    if (error.code === "23514") {
      const { data: stocks } = await db.from("stocks_librairie").select("livre_id, quantite").in("livre_id", lignes.map((l) => l.livreId));
      const manque = lignes.find((l) => l.quantite > (stocks?.find((s) => s.livre_id === l.livreId)?.quantite ?? 0));
      const stockActuel = manque ? stocks?.find((s) => s.livre_id === manque.livreId)?.quantite ?? 0 : undefined;
      return erreur({ statut: "erreur", erreur: "stockInsufficient", livreId: manque?.livreId, stockActuel });
    }
    if (error.code === "23503") return erreur({ statut: "erreur", erreur: "bookNotFound" });
    if (schemaManquant(error)) {
      console.error("enregistrerVenteGroupe : base de données non à jour (migration manquante) :", error);
      return erreur({ statut: "erreur", erreur: "databaseOutdated" });
    }
    console.error("enregistrerVenteGroupe :", error);
    return erreur({ statut: "erreur", erreur: "generic" });
  }
  const r = Array.isArray(data) ? data[0] : data;
  if (!r) return erreur({ statut: "erreur", erreur: "generic" });

  const vendues: LigneVendue[] = lignes.map((l) => ({
    livreId: l.livreId,
    nom: parId.get(l.livreId)!.nom,
    quantite: l.quantite,
    prixUnitaire: l.prix,
    total: arrondir(l.quantite * l.prix),
  }));
  return {
    statut: "succes",
    vente: {
      id: r.id,
      reference: r.reference,
      date: r.date_vente,
      nomClient,
      telephone: telephone || null,
      lignes: vendues,
      total: arrondir(vendues.reduce((s, l) => s + l.total, 0)),
    },
  };
}

/** Enregistre le PDF d'une vente par groupe (une seule fois) dans le bucket privé. */
export async function attacherPdfVenteGroupe(id: number, fichier: unknown): Promise<ResultatPdf> {
  if (!Number.isSafeInteger(id) || id < 1) return { statut: "erreur", erreur: "notFound" };
  if (!(fichier instanceof Blob) || fichier.size === 0 || fichier.type !== "application/pdf") return { statut: "erreur", erreur: "pdfInvalid" };
  if (fichier.size > PDF_TAILLE_MAX) return { statut: "erreur", erreur: "pdfTooLarge" };
  const octets = new Uint8Array(await fichier.arrayBuffer());
  if (new TextDecoder().decode(octets.subarray(0, 5)) !== "%PDF-") return { statut: "erreur", erreur: "pdfInvalid" };

  const db = supabaseServer();
  const { data: vente, error: lecture } = await db.from("ventes_groupe_librairie").select("reference, pdf_chemin").eq("id", id).maybeSingle();
  if (lecture) { console.error("attacherPdfVenteGroupe :", lecture); return { statut: "erreur", erreur: "generic" }; }
  if (!vente) return { statut: "erreur", erreur: "notFound" };
  if (vente.pdf_chemin) return { statut: "erreur", erreur: "pdfAlreadySaved" };

  // Nom interne unique (référence) ; le nom du client n'est utilisé qu'à l'affichage.
  // upsert : un envoi précédent a pu réussir sans que le lien soit enregistré.
  const chemin = `${vente.reference}.pdf`;
  const { error: envoi } = await db.storage.from(BUCKET_VENTES_GROUPE).upload(chemin, octets, { contentType: "application/pdf", upsert: true });
  if (envoi) { console.error("attacherPdfVenteGroupe (stockage) :", envoi); return { statut: "erreur", erreur: "generic" }; }

  const { data: maj, error } = await db
    .from("ventes_groupe_librairie")
    .update({ pdf_chemin: chemin, pdf_date: new Date().toISOString() })
    .eq("id", id)
    .is("pdf_chemin", null)
    .select("id");
  if (error) { console.error("attacherPdfVenteGroupe :", error); return { statut: "erreur", erreur: "generic" }; }
  if (!maj?.length) return { statut: "erreur", erreur: "pdfAlreadySaved" };
  return { statut: "succes" };
}

/** Historique des paiements : uniquement les ventes dont le PDF est enregistré, les plus récentes d'abord. */
export async function listerDocumentsVentesGroupe(): Promise<DocumentVenteGroupe[]> {
  const { data, error } = await supabaseServer()
    .from("ventes_groupe_librairie")
    .select("id, nom_client, reference, date_creation")
    .not("pdf_chemin", "is", null)
    .is("date_retrait", null) // documents retirés de l'historique : masqués
    .order("date_creation", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw error;
  return data.map((d) => ({ id: d.id, nomClient: d.nom_client, reference: d.reference, date: d.date_creation }));
}

/** Contenu du PDF d'une vente (lu côté serveur : le bucket est privé). */
export async function lirePdfVenteGroupe(id: number): Promise<{ nomClient: string; contenu: Blob } | null> {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const db = supabaseServer();
  const { data: vente, error } = await db.from("ventes_groupe_librairie").select("nom_client, pdf_chemin, date_retrait").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!vente?.pdf_chemin || vente.date_retrait) return null;
  const { data: contenu, error: telechargement } = await db.storage.from(BUCKET_VENTES_GROUPE).download(vente.pdf_chemin);
  if (telechargement) throw telechargement;
  return { nomClient: vente.nom_client, contenu };
}

/**
 * Retire un document de l'historique des paiements (accord de l'utilisateur,
 * migration 20261215090000) : la date de retrait est posée (une seule fois), puis
 * le fichier PDF est effacé du bucket. La vente elle-même reste entière et comptée.
 */
export async function retirerPdfVenteGroupe(id: number): Promise<ResultatRetrait> {
  if (!Number.isSafeInteger(id) || id < 1) return { statut: "erreur", erreur: "notFound" };
  const db = supabaseServer();
  const { data, error } = await db
    .from("ventes_groupe_librairie")
    .update({ date_retrait: new Date().toISOString() })
    .eq("id", id)
    .not("pdf_chemin", "is", null)
    .is("date_retrait", null)
    .select("pdf_chemin");
  if (error) { console.error("retirerPdfVenteGroupe :", error); return { statut: "erreur", erreur: "generic" }; }
  const chemin = data?.[0]?.pdf_chemin;
  if (!chemin) return { statut: "erreur", erreur: "notFound" };
  // Le document est déjà masqué ; si l'effacement du fichier échoue, il est seulement journalisé
  const { error: effacement } = await db.storage.from(BUCKET_VENTES_GROUPE).remove([chemin]);
  if (effacement) console.error("retirerPdfVenteGroupe (fichier) :", effacement);
  return { statut: "succes" };
}
