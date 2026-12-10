import "server-only";
import { schemaManquant } from "@/lib/supabase/erreurs";
import { supabaseServer, urlPubliqueImage } from "@/lib/supabase/server";
import { QUANTITE_MAX } from "./types";
import { lirePrix, lireQuantite } from "./vente-groupe-types";
import {
  TAILLE_PAGE_TRANSFERTS,
  type BibliothequeAssociee,
  type LigneTransfert,
  type LivreAssocie,
  type LivreEntrepotTransferable,
  type ResultatTransfert,
  type SaisieLigneTransfert,
  type TransfertAssocie,
  referenceTransfert,
} from "./associees-types";

/*
 * Espace « Bibliothèques associées » (tables *_associe(e)s).
 * Tout est filtré par l'identifiant de la bibliothèque : son catalogue, ses
 * prix, son stock et ses transferts ne se mélangent jamais avec ceux d'une
 * autre. Ma librairie et les Bibliothèques partenaires ne sont jamais lues ici ;
 * l'Entrepôt n'est lu que pour proposer ses livres au transfert et afficher le
 * titre / la couverture des livres confiés. La seule écriture qui touche
 * l'Entrepôt est le transfert (fonction SQL transferer_livres_associes).
 */

type LigneBibliotheque = {
  id: number; nom: string; telephone: string | null; pourcentage_commission: number; date_creation: string;
  livres?: { stock: { quantite: number } | null }[];
};

function versBibliotheque(b: LigneBibliotheque): BibliothequeAssociee {
  const livres = b.livres ?? [];
  return {
    id: b.id,
    nom: b.nom,
    telephone: b.telephone,
    commission: Number(b.pourcentage_commission),
    dateCreation: b.date_creation,
    nombreLivres: livres.length,
    exemplaires: livres.reduce((s, l) => s + (l.stock?.quantite ?? 0), 0),
  };
}

const COLONNES_BIBLIOTHEQUE = "id, nom, telephone, pourcentage_commission, date_creation, livres:livres_associes(stock:stocks_associes(quantite))";

export async function listerBibliothequesAssociees(): Promise<BibliothequeAssociee[]> {
  const { data, error } = await supabaseServer().from("bibliotheques_associees").select(COLONNES_BIBLIOTHEQUE).order("nom").order("id");
  if (error) throw error;
  return data.map(versBibliotheque);
}

export async function lireBibliothequeAssociee(id: number): Promise<BibliothequeAssociee | null> {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const { data, error } = await supabaseServer().from("bibliotheques_associees").select(COLONNES_BIBLIOTHEQUE).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? versBibliotheque(data) : null;
}

/** Catalogue de CETTE bibliothèque (les plus récents d'abord). */
export async function listerLivresAssocies(bibliothequeId: number): Promise<LivreAssocie[]> {
  const { data, error } = await supabaseServer()
    .from("livres_associes")
    .select("id, livre_entrepot_id, prix_vente, livre:livres_entrepot(nom, type, edition, image_url), stock:stocks_associes(quantite)")
    .eq("bibliotheque_id", bibliothequeId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw error;
  return data.map((l) => ({
    id: l.id,
    livreEntrepotId: l.livre_entrepot_id,
    nom: l.livre?.nom ?? "",
    type: l.livre?.type ?? "moyen",
    edition: l.livre?.edition ?? null,
    imageUrl: urlPubliqueImage(l.livre?.image_url ?? null),
    prixVente: Number(l.prix_vente),
    stock: l.stock?.quantite ?? 0,
  }));
}

/**
 * Livres de l'Entrepôt proposés au transfert vers UNE bibliothèque : stock et
 * prix actuels de l'Entrepôt, et prix actuel dans cette bibliothèque s'il y est déjà.
 */
export async function livresTransferables(bibliothequeId: number): Promise<LivreEntrepotTransferable[]> {
  const db = supabaseServer();
  const [{ data: livres, error }, { data: presents, error: erreurPresents }] = await Promise.all([
    db.from("livres_entrepot").select("id, nom, type, edition, prix_vente, image_url, stock:stocks_entrepot(quantite)")
      .order("created_at", { ascending: false }).order("id", { ascending: false }),
    db.from("livres_associes").select("livre_entrepot_id, prix_vente").eq("bibliotheque_id", bibliothequeId),
  ]);
  if (error) throw error;
  if (erreurPresents) throw erreurPresents;
  const prix = new Map((presents ?? []).map((p) => [p.livre_entrepot_id, Number(p.prix_vente)]));
  return livres.map((l) => ({
    id: l.id,
    nom: l.nom,
    type: l.type,
    edition: l.edition,
    imageUrl: urlPubliqueImage(l.image_url),
    prixEntrepot: Number(l.prix_vente),
    stockEntrepot: l.stock?.quantite ?? 0,
    prixBibliotheque: prix.get(l.id) ?? null,
  }));
}

/**
 * Mouvements d'UN livre du catalogue d'une bibliothèque : ses lignes de transfert
 * (plus récentes d'abord), toutes.
 */
export async function listerTransfertsLivre(bibliothequeId: number, livreAssocieId: number): Promise<LigneTransfert[]> {
  const { data, error } = await supabaseServer()
    .from("details_transferts_associes")
    .select("id, transfert_id, bibliotheque_id, livre_entrepot_id, quantite, prix_vente, stock_entrepot_apres, transfert:transferts_associes(date_transfert, bibliotheque:bibliotheques_associees(nom)), livre:livres_entrepot(nom, type)")
    .eq("bibliotheque_id", bibliothequeId)
    .eq("livre_associe_id", livreAssocieId)
    .order("transfert_id", { ascending: false })
    .order("id", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((d) => ({
    id: d.id,
    transfertId: d.transfert_id,
    date: d.transfert?.date_transfert ?? "",
    bibliothequeId: d.bibliotheque_id,
    bibliotheque: d.transfert?.bibliotheque?.nom ?? "",
    livreEntrepotId: d.livre_entrepot_id,
    livre: d.livre?.nom ?? "",
    type: d.livre?.type ?? "moyen",
    quantite: d.quantite,
    prixVente: Number(d.prix_vente),
    stockEntrepotApres: d.stock_entrepot_apres,
  }));
}

/**
 * Historique d'UNE bibliothèque : ses transferts (plus récents d'abord), chacun
 * avec TOUS ses livres. La pagination porte sur les transferts : un transfert
 * n'est jamais coupé entre deux pages (son bon PDF est donc toujours complet).
 */
export async function listerTransfertsBibliotheque(bibliotheque: { id: number; nom: string }, page = 1): Promise<{ transferts: TransfertAssocie[]; total: number }> {
  const de = (page - 1) * TAILLE_PAGE_TRANSFERTS;
  const { data, error, count } = await supabaseServer()
    .from("transferts_associes")
    .select("id, date_transfert, details:details_transferts_associes(id, livre_entrepot_id, quantite, prix_vente, stock_entrepot_apres, livre:livres_entrepot(nom, type))", { count: "exact" })
    .eq("bibliotheque_id", bibliotheque.id)
    .order("id", { ascending: false })
    .order("id", { referencedTable: "details", ascending: true })
    .range(de, de + TAILLE_PAGE_TRANSFERTS - 1);
  // PGRST103 : page au-delà de la dernière -> page vide
  if (error && error.code !== "PGRST103") throw error;
  const transferts = (data ?? []).map((t) => ({
    id: t.id,
    reference: referenceTransfert(t.id, t.date_transfert),
    date: t.date_transfert,
    lignes: (t.details ?? []).map((d) => ({
      id: d.id,
      transfertId: t.id,
      date: t.date_transfert,
      bibliothequeId: bibliotheque.id,
      bibliotheque: bibliotheque.nom,
      livreEntrepotId: d.livre_entrepot_id,
      livre: d.livre?.nom ?? "",
      type: d.livre?.type ?? "moyen",
      quantite: d.quantite,
      prixVente: Number(d.prix_vente),
      stockEntrepotApres: d.stock_entrepot_apres,
    })),
  }));
  return { transferts, total: count ?? 0 };
}

const erreur = (e: Extract<ResultatTransfert, { statut: "erreur" }>): ResultatTransfert => e;

/**
 * Transfert de plusieurs livres de l'Entrepôt vers UNE bibliothèque, en une
 * seule transaction (tout ou rien). Le prix saisi devient le prix du livre dans
 * cette bibliothèque ; le prix de l'Entrepôt ne change jamais.
 */
export async function transfererLivres(bibliothequeId: number, saisies: SaisieLigneTransfert[]): Promise<ResultatTransfert> {
  if (!Number.isSafeInteger(bibliothequeId) || bibliothequeId < 1) return erreur({ statut: "erreur", erreur: "libraryNotFound" });
  const brutes = Array.isArray(saisies) ? saisies : [];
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

  // Vérification lisible avant l'écriture (la base revérifie tout dans la transaction)
  const db = supabaseServer();
  const [{ data: bibliotheque, error: e1 }, { data: livres, error: e2 }] = await Promise.all([
    db.from("bibliotheques_associees").select("id").eq("id", bibliothequeId).maybeSingle(),
    db.from("livres_entrepot").select("id, stock:stocks_entrepot(quantite)").in("id", lignes.map((l) => l.livreId)),
  ]);
  const lecture = e1 ?? e2;
  if (lecture) {
    if (schemaManquant(lecture)) { console.error("transfererLivres : base non à jour :", lecture); return erreur({ statut: "erreur", erreur: "databaseOutdated" }); }
    console.error("transfererLivres :", lecture);
    return erreur({ statut: "erreur", erreur: "generic" });
  }
  if (!bibliotheque) return erreur({ statut: "erreur", erreur: "libraryNotFound" });
  const parId = new Map((livres ?? []).map((l) => [l.id, l.stock?.quantite ?? 0]));
  for (const l of lignes) {
    if (!parId.has(l.livreId)) return erreur({ statut: "erreur", erreur: "bookNotFound", livreId: l.livreId });
    const stock = parId.get(l.livreId)!;
    if (l.quantite > stock) return erreur({ statut: "erreur", erreur: "stockInsufficient", livreId: l.livreId, stockActuel: stock });
  }

  const { data, error } = await db.rpc("transferer_livres_associes", {
    p_bibliotheque_id: bibliothequeId,
    p_lignes: lignes.map((l) => ({ livre_id: l.livreId, quantite: l.quantite, prix_vente: l.prix })),
  });
  if (error) {
    // 23514 : stock devenu insuffisant entre la lecture et le transfert -> rien n'est enregistré
    if (error.code === "23514") {
      const { data: stocks } = await db.from("stocks_entrepot").select("livre_id, quantite").in("livre_id", lignes.map((l) => l.livreId));
      const manque = lignes.find((l) => l.quantite > (stocks?.find((s) => s.livre_id === l.livreId)?.quantite ?? 0));
      return erreur({ statut: "erreur", erreur: "stockInsufficient", livreId: manque?.livreId,
        stockActuel: manque ? stocks?.find((s) => s.livre_id === manque.livreId)?.quantite ?? 0 : undefined });
    }
    if (error.code === "23503") return erreur({ statut: "erreur", erreur: "bookNotFound" });
    if (schemaManquant(error)) {
      console.error("transfererLivres : base de données non à jour (migration manquante) :", error);
      return erreur({ statut: "erreur", erreur: "databaseOutdated" });
    }
    console.error("transfererLivres :", error);
    return erreur({ statut: "erreur", erreur: "generic" });
  }
  const r = Array.isArray(data) ? data[0] : data;
  if (!r) return erreur({ statut: "erreur", erreur: "generic" });
  return { statut: "succes", transfertId: r.transfert_id, date: r.date_transfert, livres: lignes.length, exemplaires: lignes.reduce((s, l) => s + l.quantite, 0) };
}
