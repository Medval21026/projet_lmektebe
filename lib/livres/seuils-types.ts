/*
 * Seuils de stock (types et calculs purs, partagés client / serveur).
 * Configuration PROPRE à chaque espace, totalement indépendante : l'Entrepôt,
 * Ma librairie et CHAQUE Bibliothèque partenaire ont leurs seuils (tables
 * seuils_stock_espaces et seuils_stock_bibliotheques_autres) :
 *   rupture      : quantité <= rupture
 *   stock faible : rupture < quantité <= faible
 *   disponible   : quantité > faible
 * Seul l'état affiché change avec les seuils : les quantités ne sont jamais modifiées.
 */

export type SeuilsStock = { rupture: number; faible: number };

/** Espaces ayant une configuration unique (chaque bibliothèque partenaire a la sienne, par identifiant). */
export type EspaceSeuils = "entrepot" | "librairie";

/**
 * Valeurs initiales = règles actuelles (et valeurs utilisées tant que la migration n'est pas appliquée) :
 * Entrepôt 30 / 70 ; Ma librairie 0 / 9 ; chaque Bibliothèque partenaire 0 / 9.
 */
export const SEUILS_DEFAUT: Record<EspaceSeuils | "partenaire", SeuilsStock> = {
  entrepot: { rupture: 30, faible: 70 },
  librairie: { rupture: 0, faible: 9 },
  partenaire: { rupture: 0, faible: 9 },
};

/** Plus grand seuil accepté (même plafond que les quantités). */
export const SEUIL_STOCK_MAX = 1_000_000;

export type EtatStockSeuils = "rupture" | "faible" | "disponible";

/** État du stock d'une quantité selon les seuils : badges, filtres et indicateurs utilisent cette seule règle. */
export const etatStockSelon = (stock: number, seuils: SeuilsStock): EtatStockSeuils =>
  stock <= seuils.rupture ? "rupture" : stock <= seuils.faible ? "faible" : "disponible";

export type CleErreurSeuils = "ruptureInvalid" | "faibleInvalid" | "order" | "notFound" | "databaseOutdated" | "generic";

const entier = (brut: string): number => {
  const t = brut.trim();
  if (!/^\d{1,7}$/.test(t)) return NaN;
  const n = Number(t);
  return n <= SEUIL_STOCK_MAX ? n : NaN;
};

/** Lecture des deux seuils saisis : entiers, 0 <= rupture < faible <= 1 000 000. */
export function lireSeuils(ruptureBrut: string, faibleBrut: string): { ok: true; seuils: SeuilsStock } | { ok: false; erreur: CleErreurSeuils } {
  const rupture = entier(ruptureBrut);
  if (!Number.isFinite(rupture)) return { ok: false, erreur: "ruptureInvalid" };
  const faible = entier(faibleBrut);
  if (!Number.isFinite(faible)) return { ok: false, erreur: "faibleInvalid" };
  if (faible <= rupture) return { ok: false, erreur: "order" };
  return { ok: true, seuils: { rupture, faible } };
}

export type ResultatSeuils = { statut: "succes"; seuils: SeuilsStock } | { statut: "erreur"; erreur: CleErreurSeuils };
