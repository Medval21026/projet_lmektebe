import "server-only";
import { schemaManquant } from "@/lib/supabase/erreurs";
import { supabaseServer, urlPubliqueImage } from "@/lib/supabase/server";
import { QUANTITE_MAX, type ResultatQuantite, type TypeLivre } from "./types";
import { lirePrix, lireQuantite } from "./vente-groupe-types";
import {
  TAILLE_PAGE_TRANSFERTS,
  lireQuantiteVendue,
  type BibliothequeAssociee,
  type MouvementLivreAssocie,
  type ReglementAssocie,
  type ResultatReglementAssocie,
  type SaisieLigneReglement,
  type LigneTransfert,
  type LivreAssocie,
  type LivreEntrepotTransferable,
  type ResultatTransfert,
  type SaisieLigneTransfert,
  type TransfertAssocie,
} from "./associees-types";

/*
 * Espace « Bibliothèques associées » (tables *_associe(e)s).
 * Tout est filtré par l'identifiant de la bibliothèque : son catalogue, ses
 * prix, son stock et ses transferts ne se mélangent jamais avec ceux d'une
 * autre. Ma librairie et les Bibliothèques partenaires ne sont jamais lues ici ;
 * l'Entrepôt n'est lu que pour proposer ses livres au transfert et afficher le
 * titre / la couverture des livres confiés. Les écritures qui touchent
 * l'Entrepôt sont le transfert (fonction SQL transferer_livres_associes) et le
 * « + / − » d'un livre (ajuster_stock_associe : + vient de l'Entrepôt, − y retourne ;
 * l'écart est reporté sur le bon du dernier transfert du livre).
 * Le règlement (fonction SQL regler_bibliotheque_associee) ne diminue que le
 * stock de la bibliothèque concernée.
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
    .select("id, date_transfert, details:details_transferts_associes(id, livre_entrepot_id, quantite, prix_vente, stock_entrepot_apres, livre:livres_entrepot(nom, type), reports:repartition_ajustements_associes(quantite))", { count: "exact" })
    .eq("bibliotheque_id", bibliotheque.id)
    .order("id", { ascending: false })
    .order("id", { referencedTable: "details", ascending: true })
    .range(de, de + TAILLE_PAGE_TRANSFERTS - 1);
  // PGRST103 : page au-delà de la dernière -> page vide
  if (error && error.code !== "PGRST103") throw error;
  const transferts = (data ?? []).map((t) => ({
    id: t.id,
    date: t.date_transfert,
    // Quantité du bon = quantité transférée + ajustements « + / − » reportés sur ce
    // transfert ; un livre entièrement retourné à l'Entrepôt n'apparaît plus.
    lignes: (t.details ?? []).map((d) => ({
      id: d.id,
      transfertId: t.id,
      date: t.date_transfert,
      bibliothequeId: bibliotheque.id,
      bibliotheque: bibliotheque.nom,
      livreEntrepotId: d.livre_entrepot_id,
      livre: d.livre?.nom ?? "",
      type: d.livre?.type ?? "moyen",
      quantite: d.quantite + (d.reports ?? []).reduce((s, r) => s + r.quantite, 0),
      prixVente: Number(d.prix_vente),
      stockEntrepotApres: d.stock_entrepot_apres,
    })).filter((l) => l.quantite > 0),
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

/* ---------------- Règlements ---------------- */

type LigneReglementBase = {
  id: number; date_reglement: string; pourcentage_commission: number; quantite_vendue: number;
  total_ventes: number; total_commission: number; montant_bibliotheque: number;
  details?: { id: number; livre_associe_id: number; nom_livre: string; type_livre: TypeLivre; quantite: number; prix_unitaire: number; total: number; stock_avant: number; stock_apres: number }[];
};

const COLONNES_REGLEMENT = "id, date_reglement, pourcentage_commission, quantite_vendue, total_ventes, total_commission, montant_bibliotheque, details:details_reglements_associes(id, livre_associe_id, nom_livre, type_livre, quantite, prix_unitaire, total, stock_avant, stock_apres)";

function versReglement(r: LigneReglementBase): ReglementAssocie {
  return {
    id: r.id,
    date: r.date_reglement,
    commission: Number(r.pourcentage_commission),
    quantite: r.quantite_vendue,
    totalVentes: Number(r.total_ventes),
    // montant_bibliotheque = part de la bibliothèque ; total_commission = part de DAR AL-TAYSIR (le reste)
    partBibliotheque: Number(r.montant_bibliotheque),
    partDar: Number(r.total_commission),
    lignes: (r.details ?? []).map((d) => ({
      id: d.id,
      livreAssocieId: d.livre_associe_id,
      nom: d.nom_livre,
      type: d.type_livre,
      quantite: d.quantite,
      prixUnitaire: Number(d.prix_unitaire),
      total: Number(d.total),
      stockAvant: d.stock_avant,
      stockApres: d.stock_apres,
    })),
  };
}

/**
 * Règlements d'UNE bibliothèque (plus récents d'abord), chacun avec ses lignes
 * figées : de quoi refaire son PDF à l'identique. Base sans la migration des
 * règlements : liste vide (l'espace reste utilisable).
 */
export async function listerReglementsAssocies(bibliothequeId: number): Promise<{ reglements: ReglementAssocie[]; disponible: boolean }> {
  const { data, error } = await supabaseServer()
    .from("reglements_associes")
    .select(COLONNES_REGLEMENT)
    .eq("bibliotheque_id", bibliothequeId)
    .order("date_reglement", { ascending: false })
    .order("id", { ascending: false })
    .order("id", { referencedTable: "details", ascending: true });
  if (error) {
    if (schemaManquant(error)) return { reglements: [], disponible: false };
    throw error;
  }
  return { reglements: (data ?? []).map(versReglement), disponible: true };
}

const echecReglement = (e: Extract<ResultatReglementAssocie, { statut: "erreur" }>): ResultatReglementAssocie => e;

/**
 * Règlement des livres vendus d'UNE bibliothèque, en une seule transaction (tout
 * ou rien) : seules les lignes de quantité >= 1 sont envoyées ; prix et commission
 * doivent être ceux affichés (sinon rien n'est enregistré : la saisie est relue).
 */
export async function reglerBibliotheque(bibliothequeId: number, saisies: SaisieLigneReglement[], commission: number): Promise<ResultatReglementAssocie> {
  if (!Number.isSafeInteger(bibliothequeId) || bibliothequeId < 1) return echecReglement({ statut: "erreur", erreur: "libraryNotFound" });
  if (!Number.isFinite(commission) || commission < 0 || commission > 100) return echecReglement({ statut: "erreur", erreur: "commissionChanged" });
  const brutes = Array.isArray(saisies) ? saisies : [];
  const vus = new Set<number>();
  const lignes: { livreId: number; quantite: number; prix: number }[] = [];
  for (const l of brutes) {
    const livreId = Number(l?.livreId);
    if (!Number.isSafeInteger(livreId) || livreId < 1 || vus.has(livreId)) return echecReglement({ statut: "erreur", erreur: "bookNotFound" });
    vus.add(livreId);
    const quantite = lireQuantiteVendue(l.quantite);
    if (!Number.isSafeInteger(quantite)) return echecReglement({ statut: "erreur", erreur: "quantityInvalid", livreId });
    const prix = Number(l.prix);
    if (!Number.isFinite(prix) || prix < 0) return echecReglement({ statut: "erreur", erreur: "priceChanged", livreId });
    if (quantite > 0) lignes.push({ livreId, quantite, prix });
  }
  if (lignes.length === 0) return echecReglement({ statut: "erreur", erreur: "noQuantity" });

  // Vérification lisible avant l'écriture (la base revérifie tout dans la transaction)
  const db = supabaseServer();
  const { data: stocks, error: lecture } = await db.from("livres_associes")
    .select("id, prix_vente, stock:stocks_associes(quantite)")
    .eq("bibliotheque_id", bibliothequeId)
    .in("id", lignes.map((l) => l.livreId));
  if (lecture) {
    console.error("reglerBibliotheque :", lecture);
    return echecReglement({ statut: "erreur", erreur: schemaManquant(lecture) ? "databaseOutdated" : "generic" });
  }
  const parId = new Map((stocks ?? []).map((l) => [l.id, { prix: Number(l.prix_vente), stock: l.stock?.quantite ?? 0 }]));
  for (const l of lignes) {
    const actuel = parId.get(l.livreId);
    if (!actuel) return echecReglement({ statut: "erreur", erreur: "bookNotFound", livreId: l.livreId });
    if (l.quantite > actuel.stock) return echecReglement({ statut: "erreur", erreur: "stockInsufficient", livreId: l.livreId, stockActuel: actuel.stock });
    if (actuel.prix !== l.prix) return echecReglement({ statut: "erreur", erreur: "priceChanged", livreId: l.livreId });
  }

  const { data, error } = await db.rpc("regler_bibliotheque_associee", {
    p_bibliotheque_id: bibliothequeId,
    p_lignes: lignes.map((l) => ({ livre_id: l.livreId, quantite: l.quantite, prix_unitaire: l.prix })),
    p_commission: commission,
  });
  if (error) {
    if (error.code === "23514") {
      // Stock devenu insuffisant entre la lecture et le règlement : rien n'est enregistré
      const { data: actuels } = await db.from("stocks_associes").select("livre_id, quantite").in("livre_id", lignes.map((l) => l.livreId));
      const manque = lignes.find((l) => l.quantite > (actuels?.find((s) => s.livre_id === l.livreId)?.quantite ?? 0));
      return echecReglement({ statut: "erreur", erreur: "stockInsufficient", livreId: manque?.livreId,
        stockActuel: manque ? actuels?.find((s) => s.livre_id === manque.livreId)?.quantite ?? 0 : undefined });
    }
    if (error.code === "DT031") return echecReglement({ statut: "erreur", erreur: "priceChanged" });
    if (error.code === "DT032") return echecReglement({ statut: "erreur", erreur: "commissionChanged" });
    if (error.code === "DT030") return echecReglement({ statut: "erreur", erreur: "noQuantity" });
    if (error.code === "23503") return echecReglement({ statut: "erreur", erreur: "bookNotFound" });
    if (schemaManquant(error)) {
      console.error("reglerBibliotheque : base de données non à jour (migration manquante) :", error);
      return echecReglement({ statut: "erreur", erreur: "databaseOutdated" });
    }
    console.error("reglerBibliotheque :", error);
    return echecReglement({ statut: "erreur", erreur: "generic" });
  }
  const r = Array.isArray(data) ? data[0] : data;
  if (!r) return echecReglement({ statut: "erreur", erreur: "generic" });
  // Règlement relu tel qu'enregistré (valeurs figées par la base)
  const { data: enregistre, error: relecture } = await db.from("reglements_associes").select(COLONNES_REGLEMENT)
    .eq("id", r.reglement_id).order("id", { referencedTable: "details", ascending: true }).single();
  if (relecture || !enregistre) {
    console.error("reglerBibliotheque : relecture :", relecture);
    return echecReglement({ statut: "erreur", erreur: "generic" });
  }
  return { statut: "succes", reglement: versReglement(enregistre) };
}

/**
 * Mouvements d'UN livre dans sa bibliothèque, plus récents d'abord : entrées
 * (transferts reçus de l'Entrepôt) et sorties (quantités vendues réglées).
 */
export async function listerMouvementsLivre(bibliothequeId: number, livreAssocieId: number): Promise<MouvementLivreAssocie[]> {
  const [transferts, sorties, ajustements, stock] = await Promise.all([
    listerTransfertsLivre(bibliothequeId, livreAssocieId),
    supabaseServer().from("details_reglements_associes")
      .select("id, quantite, prix_unitaire, stock_apres, reglement:reglements_associes(date_reglement)")
      .eq("bibliotheque_id", bibliothequeId)
      .eq("livre_associe_id", livreAssocieId),
    supabaseServer().from("ajustements_associes")
      .select("id, date_ajustement, quantite, stock_apres")
      .eq("bibliotheque_id", bibliothequeId)
      .eq("livre_associe_id", livreAssocieId),
    supabaseServer().from("stocks_associes").select("quantite").eq("livre_id", livreAssocieId).maybeSingle(),
  ]);
  if (sorties.error && !schemaManquant(sorties.error)) throw sorties.error;
  // Migration des ajustements pas encore appliquée : simplement aucun ajustement
  if (ajustements.error && !schemaManquant(ajustements.error)) throw ajustements.error;
  if (stock.error) throw stock.error;
  const mouvements: MouvementLivreAssocie[] = [
    ...transferts.map((t) => ({ cle: `t${t.id}`, date: t.date, sens: "entree" as const, origine: "transfert" as const, quantite: t.quantite, prix: t.prixVente, stockApres: null })),
    ...(sorties.data ?? []).map((d) => ({ cle: `r${d.id}`, date: d.reglement?.date_reglement ?? "", sens: "sortie" as const, origine: "reglement" as const,
      quantite: d.quantite, prix: Number(d.prix_unitaire), stockApres: d.stock_apres })),
    ...(ajustements.data ?? []).map((a) => ({ cle: `a${a.id}`, date: a.date_ajustement, sens: a.quantite > 0 ? "entree" as const : "sortie" as const,
      origine: "ajustement" as const, quantite: Math.abs(a.quantite), prix: null, stockApres: a.stock_apres })),
  ];
  mouvements.sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || (a.sens === b.sens ? 0 : a.sens === "sortie" ? -1 : 1));
  // Stock après chaque mouvement : en remontant depuis le stock actuel (règlements et
  // ajustements gardent le stock enregistré au moment du mouvement)
  let courant = stock.data?.quantite ?? 0;
  for (const m of mouvements) {
    if (m.stockApres === null) m.stockApres = courant;
    else courant = m.stockApres;
    courant += m.sens === "entree" ? -m.quantite : m.quantite;
  }
  return mouvements;
}

/* ---------------- Ajustement manuel de la quantité (− / +) ---------------- */

/**
 * Ajuste la quantité d'un livre dans CETTE bibliothèque (fonction SQL
 * ajuster_stock_associe : une transaction, quantité affichée revérifiée, jamais
 * négative). « + » prend les exemplaires dans l'Entrepôt, « − » les y retourne :
 * mouvement dans l'historique de l'Entrepôt ET dans celui du livre de la
 * bibliothèque. Ma librairie, les partenaires et les autres bibliothèques associées ne changent pas.
 */
export async function ajusterStockAssocie(bibliothequeId: number, livreId: number, quantiteAttendue: number, nouvelleBrute: string): Promise<ResultatQuantite> {
  const texte = String(nouvelleBrute ?? "").trim();
  const nouvelle = Number(texte);
  if (!/^\d+$/.test(texte) || nouvelle > QUANTITE_MAX) return { statut: "erreur", erreur: "quantityInvalid" };
  if (!Number.isSafeInteger(quantiteAttendue) || quantiteAttendue < 0) return { statut: "erreur", erreur: "stockChanged" };
  const db = supabaseServer();
  // Le livre doit appartenir à CETTE bibliothèque
  const { data: livre, error: lecture } = await db.from("livres_associes")
    .select("id, livre:livres_entrepot(nom), stock:stocks_associes(quantite)")
    .eq("id", livreId).eq("bibliotheque_id", bibliothequeId).maybeSingle();
  if (lecture) { console.error("ajusterStockAssocie :", lecture); return { statut: "erreur", erreur: "generic" }; }
  if (!livre) return { statut: "erreur", erreur: "notFound" };
  const nom = livre.livre?.nom ?? "";

  const { data, error } = await db.rpc("ajuster_stock_associe", { p_livre_id: livreId, p_quantite_attendue: quantiteAttendue, p_nouvelle: nouvelle });
  if (error) {
    if (schemaManquant(error)) return { statut: "erreur", erreur: "databaseOutdated" };
    if (error.code === "DT040" || error.code === "23514") {
      const { data: actuel } = await db.from("stocks_associes").select("quantite").eq("livre_id", livreId).maybeSingle();
      return { statut: "erreur", erreur: "stockChanged", quantiteActuelle: actuel?.quantite };
    }
    if (error.code === "DT041") {
      // « + » : stock de l'Entrepôt insuffisant ; rien n'a été modifié
      const { data: ligneEntrepot } = await db.from("livres_associes").select("stock:livres_entrepot(stock:stocks_entrepot(quantite))").eq("id", livreId).maybeSingle();
      return { statut: "erreur", erreur: "warehouseStockInsufficient", disponible: ligneEntrepot?.stock?.stock?.quantite ?? 0 };
    }
    if (error.code === "22023") return { statut: "erreur", erreur: "quantityInvalid" };
    if (error.code === "23503") return { statut: "erreur", erreur: "notFound" };
    console.error("ajusterStockAssocie :", error);
    return { statut: "erreur", erreur: "generic" };
  }
  const ligne = data?.[0];
  return { statut: "succes", nom, quantite: ligne?.nouvelle_quantite ?? nouvelle, modifiee: !!ligne?.ajustement_id };
}

/** Dernier mouvement du livre dans CETTE bibliothèque (+ entrée, − sortie), null s'il n'y en a aucun. */
export async function dernierMouvementLivreAssocie(bibliothequeId: number, livreId: number): Promise<number | null> {
  const [dernier] = await listerMouvementsLivre(bibliothequeId, livreId);
  return dernier ? (dernier.sens === "entree" ? dernier.quantite : -dernier.quantite) : null;
}
