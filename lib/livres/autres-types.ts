/*
 * Bibliothèques des autres (مكتبات الغير) : types et calculs partagés.
 * Les livres appartiennent aux bibliothèques partenaires ; DAR AL-TAYSIR les
 * vend et garde une commission, figée sur chaque ligne de vente.
 */

export const NOM_BIBLIOTHEQUE_MAX = 120;
export const TELEPHONE_BIBLIOTHEQUE_MAX = 30;

export type BibliothequeAutre = {
  id: number;
  nom: string;
  telephone: string | null;
  /** Taux ACTUEL (%) : s'applique aux ventes futures seulement */
  commission: number;
  logoUrl: string | null;
  nombreLivres: number;
};

/**
 * Recherche d'une bibliothèque par son nom (tashkil, hamza… ignorés) ou par son
 * téléphone (seuls les chiffres comptent : « 22 45 » trouve « 22451890 »).
 */
export function bibliothequeCorrespond(b: Pick<BibliothequeAutre, "nom" | "telephone">, rechercheNormalisee: string, normaliser: (t: string) => string): boolean {
  if (!rechercheNormalisee) return true;
  if (normaliser(b.nom).includes(rechercheNormalisee)) return true;
  const chiffres = rechercheNormalisee.replace(/\D/g, "");
  return chiffres.length > 0 && /^[\d\s+().-]+$/.test(rechercheNormalisee) && (b.telephone ?? "").replace(/\D/g, "").includes(chiffres);
}

export type LivreVenduBibliotheque = { nom: string; quantite: number; montant: number };

/**
 * Statistiques d'une bibliothèque. Les ventes (quantité vendue, chiffre
 * d'affaires, commission, part de la bibliothèque, plus vendus) sont celles de
 * la PÉRIODE EN COURS : depuis le dernier règlement, ou depuis la création.
 * Le stock restant, les titres et les quantités déposées ne dépendent pas des règlements.
 */
export type StatistiquesBibliotheque = {
  livresDifferents: number;
  /** Avant le premier règlement : total déposé ; ensuite : restant + vendu de la période (la période repart du stock restant) */
  quantiteDeposee: number;
  /** Période en cours */
  quantiteVendue: number;
  quantiteRestante: number;
  chiffreAffaires: number;
  commission: number;
  /** Part de la bibliothèque sur la période : ce qui lui reste dû */
  montantBibliotheque: number;
  periode: { debut: string; premier: boolean; derniereLigne: number | null };
  plusVendus: LivreVenduBibliotheque[];
};

export type ChampBibliotheque = "nom" | "telephone" | "commission" | "logo";
export type CleErreurBibliotheque =
  | "nameRequired"
  | "nameTooLong"
  | "phoneInvalid"
  | "commissionInvalid"
  | "imageType"
  | "imageSize"
  | "notFound"
  | "generic";

export type EtatBibliotheque =
  | { statut: "inactif" }
  | { statut: "succes"; nom: string; id: number; jeton: number }
  | { statut: "erreur"; erreur?: CleErreurBibliotheque; champs?: Partial<Record<ChampBibliotheque, CleErreurBibliotheque>>; jeton: number };

export const ETAT_BIBLIOTHEQUE_INITIAL: EtatBibliotheque = { statut: "inactif" };

/** Vente par groupe dans UNE bibliothèque : plusieurs livres en une seule vente. */
export type LigneVenteGroupeAutres = { livreId: number; quantite: string; prix: string };
export type CleErreurVenteGroupeAutres = "noBooks" | "duplicateBook" | "quantityInvalid" | "priceInvalid" | "bookNotFound" | "stockInsufficient" | "generic";
export type ResultatVenteGroupeAutres =
  | { statut: "succes"; livres: number; exemplaires: number; total: number; commission: number; bibliotheque: number; taux: number }
  | { statut: "erreur"; erreur: CleErreurVenteGroupeAutres; livreId?: number; stockActuel?: number };

/** Commission saisie : 0 à 100, deux décimales au plus (virgule acceptée), sinon NaN. */
export function lireCommission(texte: string): number {
  const t = String(texte ?? "").replace(",", ".").trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return NaN;
  const n = Number(t);
  return n >= 0 && n <= 100 ? n : NaN;
}

/** Partage d'un montant comme en base : commission arrondie au centime, le reste à la bibliothèque. */
export function partagerMontant(montant: number, commission: number): { commission: number; bibliotheque: number } {
  const c = Math.round(montant * commission) / 100;
  return { commission: c, bibliotheque: Math.round((montant - c) * 100) / 100 };
}
