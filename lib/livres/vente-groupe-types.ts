/*
 * Vente par groupe (Ma librairie) : types partagés client / serveur.
 * Une vente par groupe = plusieurs livres vendus au même client, en UNE vente
 * (fonction SQL enregistrer_vente_groupe_librairie, qui réutilise la vente existante).
 */

import type { TypeLivre } from "./types";

export const NOM_CLIENT_MAX = 120;
export const TELEPHONE_MAX = 30;
/** Taille maximale d'un PDF (bucket « ventes-groupe » : 10 Mo). */
export const PDF_TAILLE_MAX = 10 * 1024 * 1024;

/** Livre proposé dans le sélecteur (livres de Ma librairie, hors exemplaires réservés). */
export type LivreVendable = {
  id: number; nom: string; prixVente: number; stock: number;
  /** Présentation dans la liste de choix (comme « Ajouter un livre » des Bibliothèques associées) */
  type?: TypeLivre | null; edition?: string | null; imageUrl?: string | null;
};

export type LigneSaisie = { livreId: number; quantite: string; prix: string };
export type SaisieVenteGroupe = { nomClient: string; telephone: string; lignes: LigneSaisie[] };

export type CleErreurVenteGroupe =
  | "clientRequired"
  | "clientTooLong"
  | "phoneInvalid"
  | "noBooks"
  | "duplicateBook"
  | "quantityInvalid"
  | "priceInvalid"
  | "bookNotFound"
  | "stockInsufficient"
  | "databaseOutdated"
  | "generic";

/** `type` : renseigné par l'Entrepôt (colonne « Type » de son rapport de vente). */
export type LigneVendue = { livreId: number; nom: string; type?: TypeLivre; quantite: number; prixUnitaire: number; total: number };

export type VenteGroupeEnregistree = {
  id: number;
  reference: string;
  /** Date ISO de la vente */
  date: string;
  nomClient: string;
  telephone: string | null;
  lignes: LigneVendue[];
  total: number;
};

export type ResultatVenteGroupe =
  | { statut: "succes"; vente: VenteGroupeEnregistree }
  | {
      statut: "erreur";
      erreur: CleErreurVenteGroupe;
      /** Ligne concernée (quantité, prix, stock, livre introuvable) */
      livreId?: number;
      /** Stock réel au moment du refus (stock insuffisant) */
      stockActuel?: number;
    };

export type CleErreurPdf = "pdfInvalid" | "pdfTooLarge" | "pdfAlreadySaved" | "notFound" | "generic";
export type ResultatPdf = { statut: "succes" } | { statut: "erreur"; erreur: CleErreurPdf };
/** Retrait d'un document de l'historique des paiements */
export type ResultatRetrait = { statut: "succes" } | { statut: "erreur"; erreur: "notFound" | "generic" };

/** Document de l'historique des paiements : seul le nom du client est affiché. */
export type DocumentVenteGroupe = { id: number; nomClient: string; reference: string; date: string };

/** Montant arrondi au centime (évite 0.1 + 0.2). */
export const arrondir = (n: number) => Math.round(n * 100) / 100;

/** Quantité saisie : entier de 1 à `max`, sinon NaN. */
export function lireQuantite(texte: string): number {
  const t = String(texte ?? "").trim();
  return /^\d{1,7}$/.test(t) && Number(t) >= 1 ? Number(t) : NaN;
}

/** Prix saisi (virgule acceptée, 2 décimales au plus), sinon NaN. */
export function lirePrix(texte: string): number {
  const t = String(texte ?? "").replace(",", ".").trim();
  const n = /^\d{1,10}(\.\d{1,2})?$/.test(t) ? Number(t) : NaN;
  return Number.isFinite(n) ? n : NaN;
}

/** Téléphone facultatif : chiffres, espaces, +, -, (, ), point. */
export const telephoneValide = (t: string) => t === "" || (/^[+\d\s().-]+$/.test(t) && /\d/.test(t) && t.length <= TELEPHONE_MAX);

/** Nom de fichier affiché / téléchargé : « Nom du client.pdf » (caractères interdits remplacés). */
export function nomFichierPdf(nomClient: string): string {
  const propre = nomClient.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim() || "document";
  return `${propre}.pdf`;
}

/** Date et heure, fuseau de Nouakchott, format numérique fixe : « 10/12/2026 14:05 » (FR et AR). */
const FORMAT_DATE_HEURE = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Africa/Nouakchott", numberingSystem: "latn",
});
export const dateHeureFixe = (iso: string) => (iso ? FORMAT_DATE_HEURE.format(new Date(iso)).replace(",", "") : "");

/** Nom d'un PDF daté (rapport, transfert, règlement) : seulement sa date de création, ex. « 10-12-2026 00h39.pdf ». */
export const nomFichierDate = (iso: string) => nomFichierPdf(dateHeureFixe(iso).replaceAll("/", "-").replace(":", "h"));
