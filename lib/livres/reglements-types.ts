/*
 * Règlement périodique d'une bibliothèque (« Faire le règlement ») : types et
 * calculs partagés entre le serveur et le navigateur.
 *
 * Une période commence à la création de la bibliothèque (premier règlement) ou
 * au règlement précédent, et se termine au moment du règlement. Ses ventes sont
 * les lignes de vente d'identifiant supérieur à la dernière ligne déjà réglée :
 * rien n'est effacé, les statistiques de la période repartent simplement à zéro.
 */

import { FUSEAU } from "./rapports-types";

/** Taille maximale du PDF d'un règlement (comme les rapports) */
export const REGLEMENT_PDF_TAILLE_MAX = 50 * 1024 * 1024;

const JOUR_MS = 86_400_000;

/** Jour calendaire (AAAA-MM-JJ) d'un instant, à l'heure de Nouakchott. */
export function jourLocal(instant: string | Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(instant));
}

/**
 * Nombre de jours (calendaires, heure de Nouakchott) écoulés depuis le début de
 * la période : 0 le jour même, 1 le lendemain… Jamais négatif.
 */
export function joursDepuis(debut: string, maintenant: Date | string = new Date()): number {
  const a = Date.parse(`${jourLocal(debut)}T00:00:00Z`);
  const b = Date.parse(`${jourLocal(maintenant)}T00:00:00Z`);
  return Math.max(0, Math.round((b - a) / JOUR_MS));
}

/** Nom affiché d'un règlement : « 2026-11-20 - 2026-12-08 » (date de début - date de fin) */
export const nomReglement = (debut: string, fin: string) => `${jourLocal(debut)} - ${jourLocal(fin)}`;

/** Nom du fichier PDF téléchargé : « Reglement_2026-11-20_2026-12-08.pdf » */
export const nomFichierReglement = (debut: string, fin: string) => `Reglement_${jourLocal(debut)}_${jourLocal(fin)}.pdf`;

/** Emplacement du PDF dans le bucket privé « rapports » */
export const cheminPdfReglement = (bibliothequeId: number, reglementId: number) => `reglements/${bibliothequeId}/${reglementId}.pdf`;

/** Une ligne du tableau : un livre (et un prix, si un livre a été vendu à plusieurs prix) */
export type LigneReglement = {
  livreId: number;
  nom: string;
  quantite: number;
  prixUnitaire: number;
  totalVentes: number;
  commission: number;
  partBibliotheque: number;
};

export type TotauxReglement = {
  quantite: number;
  totalVentes: number;
  commission: number;
  partBibliotheque: number;
};

/** Ce que montre la confirmation, calculé sur le serveur au moment de l'ouverture */
export type ApercuReglement = TotauxReglement & {
  /** Début de la période : dernier règlement, ou création de la bibliothèque */
  debut: string;
  /** Fin prévue : maintenant */
  fin: string;
  jours: number;
  /** Dernière ligne de vente couverte (null : aucune vente dans la période) */
  derniereLigne: number | null;
  premier: boolean;
};

/** Un règlement enregistré (définitif) */
export type Reglement = TotauxReglement & {
  id: number;
  bibliothequeId: number;
  bibliotheque: string;
  debut: string;
  fin: string;
  jours: number;
  creeLe: string;
  pdf: boolean;
  lignes: LigneReglement[];
};

export type ResumeReglement = Omit<Reglement, "lignes" | "bibliotheque" | "bibliothequeId">;

export type CleErreurReglement =
  | "notFound"
  | "noSales"
  | "alreadySettled"
  | "changed"
  | "nothingOwed"
  | "pdfGeneration"
  | "pdfInvalid"
  | "pdfTooLarge"
  | "generic";

export type ResultatApercu = { statut: "succes"; apercu: ApercuReglement } | { statut: "erreur"; erreur: CleErreurReglement };
export type ResultatReglement = { statut: "succes"; reglement: Reglement } | { statut: "erreur"; erreur: CleErreurReglement; apercu?: ApercuReglement };
export type ResultatEnvoiReglement = { statut: "succes"; url: string } | { statut: "erreur"; erreur: CleErreurReglement };
export type ResultatPdfReglement = { statut: "succes" } | { statut: "erreur"; erreur: CleErreurReglement };

/** Totaux d'une liste de lignes (au centime) */
export function totaliser(lignes: Pick<LigneReglement, "quantite" | "totalVentes" | "commission" | "partBibliotheque">[]): TotauxReglement {
  const c = (n: number) => Math.round(n * 100);
  let q = 0, v = 0, k = 0, p = 0;
  for (const l of lignes) { q += l.quantite; v += c(l.totalVentes); k += c(l.commission); p += c(l.partBibliotheque); }
  return { quantite: q, totalVentes: v / 100, commission: k / 100, partBibliotheque: p / 100 };
}
