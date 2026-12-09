import type { TypeLivre } from "./types";

/*
 * Entrepôt (المستودع) : types et calculs purs, partagés client / serveur.
 * L'entrepôt est un espace indépendant : ses livres (livres_entrepot), son
 * stock (stocks_entrepot) et ses ventes par groupe (ventes_entrepot +
 * ventes_groupe_entrepot). Aucun calcul ici ne lit un autre espace.
 */

/**
 * Seuils de l'entrepôt (demande du 2026-12-09) : rupture = 30 exemplaires ou moins,
 * stock faible = 31 à 70, normal (disponible) = plus de 70.
 * Propres à l'entrepôt : Ma librairie et les bibliothèques gardent leurs seuils.
 */
export const SEUIL_RUPTURE_ENTREPOT = 30;
export const SEUIL_STOCK_FAIBLE_ENTREPOT = 70;

/** Ventes par page dans l'historique. */
export const TAILLE_PAGE_ENTREPOT = 20;

/** Dossier des PDF de vente de l'entrepôt (servis par l'application). */
export const CHEMIN_PDF_ENTREPOT = "/entrepot/ventes";

/* ------------------------------------------------------------------ */
/* Statistiques (depuis le début)                                      */
/* ------------------------------------------------------------------ */

/** Ligne de vente de l'entrepôt. */
export type LigneVenteEntrepot = { venteId: number; livreId: number; nom: string; quantite: number; prixUnitaire: number };
/** Livre de l'entrepôt avec son stock actuel. */
export type LivreStockEntrepot = { id: number; nom: string; stock: number };
export type LivreClasse = { id: number; nom: string; quantite: number; montant: number };

export type StatistiquesEntrepot = {
  /** Stock actuel */
  nombreLivres: number;
  stockTotal: number;
  enRupture: number;
  stockFaible: number;
  disponibles: number;
  /** Ventes depuis le début */
  nombreVentes: number;
  quantiteVendue: number;
  chiffreAffaires: number;
  plusVendus: LivreClasse[];
  /** Livres actuels de l'entrepôt, du moins vendu au plus vendu (0 compris) */
  moinsVendus: LivreClasse[];
  /** Livres en rupture puis en stock faible (stock croissant) */
  alertesStock: LivreStockEntrepot[];
};

const centimes = (n: number) => Math.round(n * 100);

export type EtatStockEntrepot = "rupture" | "faible" | "disponible";
export const etatStockEntrepot = (stock: number): EtatStockEntrepot =>
  stock <= SEUIL_RUPTURE_ENTREPOT ? "rupture" : stock <= SEUIL_STOCK_FAIBLE_ENTREPOT ? "faible" : "disponible";

/**
 * Statistiques de l'entrepôt à partir de TOUTES ses lignes de vente et de ses
 * livres actuels. Chaque ligne n'est comptée qu'une fois ; montants en centimes.
 * Classement par LIVRE : deux livres de même nom restent distincts.
 */
export function calculerStatistiquesEntrepot(lignes: LigneVenteEntrepot[], livres: LivreStockEntrepot[]): StatistiquesEntrepot {
  let stockTotal = 0, enRupture = 0, stockFaible = 0;
  for (const l of livres) {
    stockTotal += l.stock;
    const e = etatStockEntrepot(l.stock);
    if (e === "rupture") enRupture += 1; else if (e === "faible") stockFaible += 1;
  }

  const ventes = new Set<number>();
  let quantiteVendue = 0, caCentimes = 0;
  const parLivre = new Map<number, { id: number; nom: string; quantite: number; c: number }>();
  for (const l of lignes) {
    ventes.add(l.venteId);
    quantiteVendue += l.quantite;
    caCentimes += l.quantite * centimes(l.prixUnitaire);
    const v = parLivre.get(l.livreId) ?? { id: l.livreId, nom: l.nom, quantite: 0, c: 0 };
    v.quantite += l.quantite; v.c += l.quantite * centimes(l.prixUnitaire);
    parLivre.set(l.livreId, v);
  }

  const plusVendus = [...parLivre.values()].map((v) => ({ id: v.id, nom: v.nom, quantite: v.quantite, montant: v.c / 100 }))
    .sort((x, y) => y.quantite - x.quantite || y.montant - x.montant || x.nom.localeCompare(y.nom) || x.id - y.id);
  const moinsVendus = livres
    .map((l) => { const v = parLivre.get(l.id); return { id: l.id, nom: l.nom, quantite: v?.quantite ?? 0, montant: v ? v.c / 100 : 0 }; })
    .sort((x, y) => x.quantite - y.quantite || x.montant - y.montant || x.nom.localeCompare(y.nom) || x.id - y.id);
  const alertesStock = livres.filter((l) => etatStockEntrepot(l.stock) !== "disponible")
    .sort((x, y) => x.stock - y.stock || x.nom.localeCompare(y.nom) || x.id - y.id);

  return {
    nombreLivres: livres.length, stockTotal, enRupture, stockFaible, disponibles: livres.length - enRupture - stockFaible,
    nombreVentes: ventes.size, quantiteVendue, chiffreAffaires: caCentimes / 100, plusVendus, moinsVendus, alertesStock,
  };
}

/* ------------------------------------------------------------------ */
/* Historique des ventes par groupe                                    */
/* ------------------------------------------------------------------ */

export type LigneDetailVente = { livreId: number; nom: string; type: TypeLivre; quantite: number; prixUnitaire: number; total: number };

/** Vente de l'entrepôt avec son client (vente par groupe) et son PDF. */
export type VenteEntrepot = {
  /** Identifiant de la vente (ventes_entrepot) */
  id: number;
  date: string;
  lignes: LigneDetailVente[];
  quantite: number;
  total: number;
  /** Client et PDF (ventes_groupe_entrepot) ; null pour une vente sans client */
  groupe: { id: number; reference: string; nomClient: string; telephone: string | null; aPdf: boolean } | null;
};

/** Total d'une liste de lignes (quantité × prix), au centime. */
export const totalLignes = (lignes: { quantite: number; prixUnitaire: number }[]) =>
  Math.round(lignes.reduce((s, l) => s + l.quantite * centimes(l.prixUnitaire), 0)) / 100;

/** Numéro de page lu dans l'URL (1 par défaut). */
export function lirePage(brut: unknown): number {
  const n = typeof brut === "string" && /^\d{1,6}$/.test(brut) ? Number(brut) : 1;
  return Math.max(1, n);
}
