/*
 * Enregistrement de plusieurs livres en une opération (Ma librairie) :
 * types et calculs partagés client / serveur. Côté base, une seule fonction
 * transactionnelle (enregistrer_achat_multiple_librairie) réutilise l'achat existant.
 * Choix de l'utilisateur : chaque ligne crée un NOUVEAU livre (« Les livres de
 * commerce »), même si un livre du même nom existe déjà.
 */

import { lirePrix, lireQuantite } from "./vente-groupe-types";
import { QUANTITE_MAX, TYPES_LIVRE, type TypeLivre } from "./types";

export { lirePrix, lireQuantite };

/** Nombre maximal de lignes par opération. */
export const LIGNES_MAX = 200;
/** Longueur maximale d'un nom de livre saisi. */
export const NOM_LIVRE_MAX = 300;

/** Nom comparé comme en base (public.normaliser_nom_livre) : espaces réduits, minuscules. */
export const normaliserNomLivre = (nom: string) => nom.replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Type d'un livre nouveau déduit de son prix (même règle qu'en base) :
 * moins de 500 MRU petit, de 500 à 1500 moyen, au-delà grand
 * (prix médians actuels : petit 200, moyen 800, grand 2300).
 */
export function typeEstime(prix: number): TypeLivre {
  return prix < 500 ? "petit" : prix <= 1500 ? "moyen" : "grand";
}

/** Montant en centimes entiers (pas d'erreur d'arrondi dans les sommes). */
const centimes = (n: number) => Math.round(n * 100);

/** Total d'une ligne (quantité × prix unitaire), ou null si la saisie est incomplète. */
export function totalLigne(quantite: string, prix: string): number | null {
  const q = lireQuantite(quantite), p = lirePrix(prix);
  return Number.isFinite(q) && Number.isFinite(p) ? (q * centimes(p)) / 100 : null;
}

/** TOTAL GÉNÉRAL : somme des totaux des lignes complètes. */
export function totalGeneral(lignes: { quantite: string; prix: string }[]): number {
  return lignes.reduce((s, l) => { const t = totalLigne(l.quantite, l.prix); return t === null ? s : s + centimes(t); }, 0) / 100;
}

export type LigneSaisieAchat = { nom: string; quantite: string; prix: string; type?: TypeLivre | "" };
export type SaisieAchatMultiple = { lignes: LigneSaisieAchat[] };

export type CleErreurAchatMultiple =
  | "noBooks"
  | "tooManyLines"
  | "nameRequired"
  | "nameTooLong"
  | "quantityInvalid"
  | "priceInvalid"
  | "generic";

/** Erreur d'une ligne (index dans la saisie). */
export type ErreurLigneAchat = { index: number; erreur: CleErreurAchatMultiple };

/** Vérifie la saisie ; renvoie toutes les erreurs de ligne (vide = valide). */
export function verifierSaisie(lignes: LigneSaisieAchat[]): { general?: CleErreurAchatMultiple; lignes: ErreurLigneAchat[] } {
  if (!Array.isArray(lignes) || lignes.length === 0) return { general: "noBooks", lignes: [] };
  if (lignes.length > LIGNES_MAX) return { general: "tooManyLines", lignes: [] };
  const erreurs: ErreurLigneAchat[] = [];
  lignes.forEach((l, index) => {
    const nom = String(l?.nom ?? "").replace(/\s+/g, " ").trim();
    if (!nom) erreurs.push({ index, erreur: "nameRequired" });
    else if (nom.length > NOM_LIVRE_MAX) erreurs.push({ index, erreur: "nameTooLong" });
    const q = lireQuantite(String(l?.quantite ?? ""));
    if (!(q <= QUANTITE_MAX)) erreurs.push({ index, erreur: "quantityInvalid" });
    if (!(lirePrix(String(l?.prix ?? "")) <= 9_999_999_999)) erreurs.push({ index, erreur: "priceInvalid" });
    if (l?.type && !(TYPES_LIVRE as readonly string[]).includes(l.type)) erreurs.push({ index, erreur: "generic" });
  });
  return { lignes: erreurs };
}

export type ResultatAchatMultiple =
  | { statut: "succes"; achatId: number; livres: number; livresCrees: number; exemplaires: number; total: number }
  | { statut: "erreur"; erreur: CleErreurAchatMultiple; lignes?: ErreurLigneAchat[] };
