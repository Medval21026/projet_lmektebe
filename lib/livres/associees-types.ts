import type { TypeLivre } from "./types";
import { arrondir, nomFichierPdf } from "./vente-groupe-types";

/*
 * Bibliothèques associées (المكتبات المرتبطة) : types et règles partagés client / serveur.
 * DAR AL-TAYSIR leur CONFIE des livres de son Entrepôt (transferts). Chaque
 * bibliothèque a sa fiche, son catalogue, son stock, ses prix, son historique
 * de transferts et ses règlements (livres vendus : le pourcentage de la fiche est
 * la part de la bibliothèque, DAR AL-TAYSIR reçoit le reste). Pas de statistiques
 * par bibliothèque.
 */

export const NOM_ASSOCIEE_MAX = 120;
export const TELEPHONE_ASSOCIEE_MAX = 30;
/** Transferts par page dans l'historique d'une bibliothèque (un transfert n'est jamais coupé entre deux pages). */
export const TAILLE_PAGE_TRANSFERTS = 10;

export type BibliothequeAssociee = {
  id: number;
  nom: string;
  telephone: string | null;
  /** Commission de la bibliothèque (%) = SA part des ventes ; DAR AL-TAYSIR reçoit le reste */
  commission: number;
  /** Date de création (AAAA-MM-JJ) */
  dateCreation: string;
  /** Nombre de livres différents de son catalogue */
  nombreLivres: number;
  /** Exemplaires en stock dans cette bibliothèque */
  exemplaires: number;
};

/** Livre du catalogue d'UNE bibliothèque : titre, type et couverture de la fiche de l'Entrepôt ; prix et stock propres. */
export type LivreAssocie = {
  /** Identifiant de la fiche dans la bibliothèque (livres_associes) */
  id: number;
  livreEntrepotId: number;
  nom: string;
  type: TypeLivre;
  edition: string | null;
  imageUrl: string | null;
  /** Prix de vente propre à cette bibliothèque */
  prixVente: number;
  stock: number;
};

/** Livre de l'Entrepôt proposé au transfert. */
export type LivreEntrepotTransferable = {
  id: number;
  nom: string;
  type: TypeLivre;
  edition: string | null;
  imageUrl: string | null;
  /** Prix actuel de l'Entrepôt */
  prixEntrepot: number;
  stockEntrepot: number;
  /** Prix actuel dans la bibliothèque si le livre y est déjà ; null sinon */
  prixBibliotheque: number | null;
};

/** Une ligne de l'historique des transferts. */
export type LigneTransfert = {
  id: number;
  transfertId: number;
  date: string;
  bibliothequeId: number;
  bibliotheque: string;
  livreEntrepotId: number;
  livre: string;
  type: TypeLivre;
  quantite: number;
  prixVente: number;
  stockEntrepotApres: number;
};

/**
 * État du stock d'un livre dans une bibliothèque associée : même règle que
 * « Mes livres » de Ma librairie (rupture à 0, stock faible de 1 à 9).
 */
export const SEUIL_FAIBLE_ASSOCIEE = 9;
export type EtatStockAssocie = "rupture" | "faible" | "disponible";
export const etatStockAssocie = (stock: number): EtatStockAssocie =>
  stock <= 0 ? "rupture" : stock <= SEUIL_FAIBLE_ASSOCIEE ? "faible" : "disponible";

/** Date et heure d'un transfert, fuseau de Nouakchott, format numérique fixe : « 10/12/2026 14:05 » (FR et AR). */
const FORMAT_DATE_HEURE = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Africa/Nouakchott", numberingSystem: "latn",
});
export const dateHeureTransfert = (iso: string) => (iso ? FORMAT_DATE_HEURE.format(new Date(iso)).replace(",", "") : "");

/* ---------------- Historique : un transfert et ses livres ---------------- */

/** Un transfert (Entrepôt -> une bibliothèque) avec ses livres, dans l'ordre de saisie. */
export type TransfertAssocie = { id: number; date: string; lignes: LigneTransfert[] };

/** Valeur d'une ligne : quantité × prix enregistré dans la bibliothèque (arrondi au centime). */
export const totalLigneTransfert = (l: { quantite: number; prixVente: number }) => arrondir(l.quantite * l.prixVente);

/** Chiffres d'un transfert : livres différents, exemplaires, valeur totale (quantité × prix de chaque livre). */
export function syntheseTransfert(lignes: { quantite: number; prixVente: number }[]) {
  return {
    livres: lignes.length,
    exemplaires: lignes.reduce((s, l) => s + l.quantite, 0),
    total: arrondir(lignes.reduce((s, l) => s + totalLigneTransfert(l), 0)),
  };
}

/** Nom d'un PDF daté (transfert ou règlement) : seulement sa date de création, ex. « 10-12-2026 00h39.pdf ». */
export const nomFichierDate = (iso: string) =>
  nomFichierPdf(dateHeureTransfert(iso).replaceAll("/", "-").replace(":", "h"));
export const nomFichierTransfert = nomFichierDate;

/* ---------------- Règlement des livres vendus ---------------- */

/** Saisie d'une ligne du règlement : quantité vendue (texte du champ, vide = 0) et prix affiché. */
export type SaisieLigneReglement = { livreId: number; quantite: string; prix: number };

/** Quantité vendue saisie : vide = 0 (non vendu) ; entier de 0 à 1 000 000 ; sinon NaN. */
export function lireQuantiteVendue(texte: string): number {
  const t = String(texte ?? "").trim();
  if (t === "") return 0;
  return /^\d{1,7}$/.test(t) && Number(t) <= 1_000_000 ? Number(t) : NaN;
}

/**
 * Calcul d'un règlement (mêmes règles que la base) :
 * total = somme (prix × quantité), arrondie au centime ligne par ligne ;
 * part de la bibliothèque = total × pourcentage de SA commission / 100 (arrondie) ;
 * part de DAR AL-TAYSIR = total − part de la bibliothèque.
 * (Différent des Bibliothèques partenaires : ici le pourcentage est celui de la bibliothèque.)
 */
export function calculerReglement(lignes: { quantite: number; prix: number }[], pourcentageBibliotheque: number) {
  const total = arrondir(lignes.reduce((s, l) => s + arrondir(l.prix * l.quantite), 0));
  const partBibliotheque = arrondir((total * pourcentageBibliotheque) / 100);
  return { quantite: lignes.reduce((s, l) => s + l.quantite, 0), total, partBibliotheque, partDar: arrondir(total - partBibliotheque) };
}

/** Pourcentage de DAR AL-TAYSIR = 100 − pourcentage de la bibliothèque. */
export function pourcentageDar(pourcentageBibliotheque: number) {
  return arrondir(100 - pourcentageBibliotheque);
}

/** Une ligne enregistrée d'un règlement (valeurs figées au moment du règlement). */
export type LigneReglementAssocie = {
  id: number;
  livreAssocieId: number;
  nom: string;
  type: TypeLivre;
  quantite: number;
  prixUnitaire: number;
  total: number;
  stockAvant: number;
  stockApres: number;
};

/** Un règlement enregistré : pourcentage, totaux et lignes figés. */
export type ReglementAssocie = {
  id: number;
  date: string;
  /** Pourcentage de la bibliothèque appliqué (figé) ; DAR AL-TAYSIR : 100 − ce pourcentage */
  commission: number;
  quantite: number;
  totalVentes: number;
  /** Part de la bibliothèque associée = total × commission / 100 */
  partBibliotheque: number;
  /** Part de DAR AL-TAYSIR = total − part de la bibliothèque */
  partDar: number;
  lignes: LigneReglementAssocie[];
};

export type CleErreurReglementAssocie =
  | "noQuantity"
  | "quantityInvalid"
  | "stockInsufficient"
  | "priceChanged"
  | "commissionChanged"
  | "bookNotFound"
  | "libraryNotFound"
  | "databaseOutdated"
  | "generic";

export type ResultatReglementAssocie =
  | { statut: "succes"; reglement: ReglementAssocie }
  | { statut: "erreur"; erreur: CleErreurReglementAssocie; livreId?: number; stockActuel?: number };

/** Un mouvement d'un livre dans sa bibliothèque : entrée (transfert reçu) ou sortie (vente réglée). */
export type MouvementLivreAssocie = {
  cle: string;
  date: string;
  sens: "entree" | "sortie";
  origine: "transfert" | "reglement";
  quantite: number;
  prix: number;
  /** Stock de la bibliothèque après le mouvement (enregistré pour les sorties, recalculé pour les entrées) */
  stockApres: number | null;
};

/* ---------------- Fiche ---------------- */

export type ChampAssociee = "nom" | "telephone" | "commission" | "dateCreation";
export type CleErreurAssociee =
  | "nameRequired"
  | "nameTooLong"
  | "phoneInvalid"
  | "commissionInvalid"
  | "dateInvalid"
  | "notFound"
  | "databaseOutdated"
  | "generic";

export type EtatAssociee =
  | { statut: "inactif" }
  | { statut: "succes"; nom: string; id: number; jeton: number }
  | { statut: "erreur"; erreur?: CleErreurAssociee; champs?: Partial<Record<ChampAssociee, CleErreurAssociee>>; jeton: number };

export const ETAT_ASSOCIEE_INITIAL: EtatAssociee = { statut: "inactif" };

/** Date AAAA-MM-JJ valide (calendrier réel), sinon null. */
export function lireDate(texte: string): string | null {
  const t = String(texte ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return null;
  const d = new Date(`${t}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t && t >= "1900-01-01" && t <= "2999-12-31" ? t : null;
}

/* ---------------- Transfert ---------------- */

/** Saisie d'une ligne de transfert (texte des champs). */
export type SaisieLigneTransfert = { livreId: number; quantite: string; prix: string };

export type CleErreurTransfert =
  | "noBooks"
  | "duplicateBook"
  | "quantityInvalid"
  | "priceInvalid"
  | "bookNotFound"
  | "libraryNotFound"
  | "stockInsufficient"
  | "databaseOutdated"
  | "generic";

export type ResultatTransfert =
  | { statut: "succes"; transfertId: number; date: string; livres: number; exemplaires: number }
  | { statut: "erreur"; erreur: CleErreurTransfert; livreId?: number; stockActuel?: number };

export type ResultatPrix =
  | { statut: "succes"; nom: string; prix: number }
  | { statut: "erreur"; erreur: "priceInvalid" | "notFound" | "generic" };
