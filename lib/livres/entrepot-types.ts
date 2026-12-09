import { TYPES_LIVRE, type TypeLivre } from "./types";

/*
 * Entrepôt (المستودع) : types et calculs purs, partagés client / serveur.
 * L'entrepôt est un espace indépendant : ses livres (livres_entrepot), son
 * stock (stocks_entrepot), ses ventes (ventes_entrepot) et ses mouvements
 * (mouvements_stock, systeme = 'entrepot'). Aucun calcul ici ne lit un autre espace.
 */

/** Stock faible de l'entrepôt : de 1 à 9 exemplaires (0 = rupture), comme « Mes livres ». */
export const SEUIL_STOCK_FAIBLE_ENTREPOT = 9;

/** Lignes par page (historiques des ventes et des mouvements). */
export const TAILLE_PAGE_ENTREPOT = 20;

/* ------------------------------------------------------------------ */
/* Période (filtre de dates)                                           */
/* ------------------------------------------------------------------ */

/** Raccourcis de période ; « perso » = dates saisies (du / au). */
export const PERIODES = ["7j", "30j", "mois", "annee", "tout"] as const;
export type CodePeriode = (typeof PERIODES)[number];

/** Période résolue : jours calendaires inclus (AAAA-MM-JJ, heure de Nouakchott), null = sans borne. */
export type Periode = { code: CodePeriode | "perso"; du: string | null; au: string | null };

const JOUR_MS = 86_400_000;
const estJour = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
  && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

/** Jour décalé de `n` jours (AAAA-MM-JJ). */
export const decalerJour = (jour: string, n: number) => new Date(Date.parse(`${jour}T00:00:00Z`) + n * JOUR_MS).toISOString().slice(0, 10);

/**
 * Lit la période dans l'URL (?periode=30j ou ?du=…&au=…). `aujourdhui` : jour courant
 * à Nouakchott. Dates invalides ignorées ; du > au : les deux sont échangées.
 */
export function lirePeriode(params: { periode?: unknown; du?: unknown; au?: unknown }, aujourdhui: string, parDefaut: CodePeriode = "30j"): Periode {
  const du = estJour(params.du) ? params.du : null;
  const au = estJour(params.au) ? params.au : null;
  if (du || au) {
    if (du && au && du > au) return { code: "perso", du: au, au: du };
    return { code: "perso", du, au };
  }
  const code = (PERIODES as readonly unknown[]).includes(params.periode) ? (params.periode as CodePeriode) : parDefaut;
  switch (code) {
    case "7j": return { code, du: decalerJour(aujourdhui, -6), au: aujourdhui };
    case "30j": return { code, du: decalerJour(aujourdhui, -29), au: aujourdhui };
    case "mois": return { code, du: `${aujourdhui.slice(0, 8)}01`, au: aujourdhui };
    case "annee": return { code, du: `${aujourdhui.slice(0, 4)}-01-01`, au: aujourdhui };
    default: return { code: "tout", du: null, au: null };
  }
}

/** Le jour (AAAA-MM-JJ) est dans la période (bornes incluses). */
export const dansPeriode = (jour: string, p: Pick<Periode, "du" | "au">) => (!p.du || jour >= p.du) && (!p.au || jour <= p.au);

/**
 * Bornes UTC d'une période pour filtrer en base : [debut, finExclue).
 * Nouakchott est à UTC+0 toute l'année (pas d'heure d'été) : minuit local = minuit UTC.
 */
export const bornesUtc = (p: Pick<Periode, "du" | "au">) => ({
  debut: p.du ? `${p.du}T00:00:00Z` : null,
  finExclue: p.au ? `${decalerJour(p.au, 1)}T00:00:00Z` : null,
});

/* ------------------------------------------------------------------ */
/* Statistiques                                                        */
/* ------------------------------------------------------------------ */

/** Ligne de vente de l'entrepôt (jour = jour de la vente à Nouakchott). */
export type LigneVenteEntrepot = { venteId: number; jour: string; livreId: number; nom: string; type: TypeLivre; quantite: number; prixUnitaire: number };
/** Livre de l'entrepôt avec son stock actuel. */
export type LivreStockEntrepot = { id: number; nom: string; type: TypeLivre; stock: number };

export type PointTemps = { cle: string; ventes: number; quantite: number; montant: number };
export type LivreClasse = { id: number; nom: string; quantite: number; montant: number };

export type StatistiquesEntrepot = {
  /** Stock actuel (indépendant de la période) */
  nombreLivres: number;
  stockTotal: number;
  enRupture: number;
  stockFaible: number;
  disponibles: number;
  /** Ventes de la période */
  nombreVentes: number;
  quantiteVendue: number;
  chiffreAffaires: number;
  /** Jours de la période (au plus JOURS_MAX derniers jours), avec les jours sans vente */
  parJour: PointTemps[];
  /** La série par jour a été limitée aux JOURS_MAX derniers jours de la période */
  joursTronques: boolean;
  /** Mois de la période (AAAA-MM), avec les mois sans vente */
  parMois: PointTemps[];
  /** Chiffre d'affaires cumulé, jour par jour (mêmes jours que parJour) */
  cumulParJour: { cle: string; montant: number }[];
  parType: { type: TypeLivre; quantite: number; montant: number }[];
  plusVendus: LivreClasse[];
  /** Livres actuels de l'entrepôt, du moins vendu au plus vendu (0 compris) */
  moinsVendus: LivreClasse[];
  /** Livres en rupture puis en stock faible (stock croissant) */
  alertesStock: LivreStockEntrepot[];
};

/** Nombre maximal de jours affichés dans « Ventes par jour ». */
export const JOURS_MAX = 92;

const arrondir = (n: number) => Math.round(n * 100) / 100;
const centimes = (n: number) => Math.round(n * 100);

/** Liste des jours de `du` à `au` inclus. */
function jours(du: string, au: string): string[] {
  const liste: string[] = [];
  for (let j = du; j <= au; j = decalerJour(j, 1)) liste.push(j);
  return liste;
}

/** Liste des mois (AAAA-MM) de `du` à `au` inclus. */
function mois(du: string, au: string): string[] {
  const liste: string[] = [];
  let [a, m] = du.slice(0, 7).split("-").map(Number);
  const fin = au.slice(0, 7);
  for (;;) {
    const cle = `${a}-${String(m).padStart(2, "0")}`;
    liste.push(cle);
    if (cle >= fin) break;
    m += 1;
    if (m > 12) { m = 1; a += 1; }
  }
  return liste;
}

export const etatStockEntrepot = (stock: number): "rupture" | "faible" | "disponible" =>
  stock <= 0 ? "rupture" : stock <= SEUIL_STOCK_FAIBLE_ENTREPOT ? "faible" : "disponible";

/**
 * Calcule les statistiques de l'entrepôt pour une période, à partir de TOUTES
 * ses lignes de vente (filtrées ici par jour) et de ses livres actuels.
 * Chaque ligne n'est comptée qu'une fois ; montants calculés en centimes.
 */
export function calculerStatistiquesEntrepot(lignesToutes: LigneVenteEntrepot[], livres: LivreStockEntrepot[], periode: Pick<Periode, "du" | "au">, aujourdhui: string): StatistiquesEntrepot {
  const lignes = lignesToutes.filter((l) => dansPeriode(l.jour, periode));

  // Stock actuel
  let stockTotal = 0, enRupture = 0, stockFaible = 0;
  for (const l of livres) {
    stockTotal += l.stock;
    const e = etatStockEntrepot(l.stock);
    if (e === "rupture") enRupture += 1; else if (e === "faible") stockFaible += 1;
  }

  // Totaux de la période
  const ventes = new Set<number>();
  let quantiteVendue = 0, caCentimes = 0;
  for (const l of lignes) { ventes.add(l.venteId); quantiteVendue += l.quantite; caCentimes += l.quantite * centimes(l.prixUnitaire); }

  // Étendue des séries : la période, ou (sans borne) de la première vente à aujourd'hui
  const premierJour = lignes.reduce<string | null>((min, l) => (min === null || l.jour < min ? l.jour : min), null);
  const debut = periode.du ?? premierJour ?? aujourdhui;
  const fin = periode.au ?? aujourdhui;
  const toutJours = debut <= fin ? jours(debut, fin) : [];
  const joursSerie = toutJours.slice(-JOURS_MAX);

  const serie = (cles: string[], cleDe: (l: LigneVenteEntrepot) => string): PointTemps[] => {
    const m = new Map(cles.map((c) => [c, { ventes: new Set<number>(), quantite: 0, centimes: 0 }]));
    for (const l of lignes) {
      const p = m.get(cleDe(l));
      if (!p) continue;
      p.ventes.add(l.venteId); p.quantite += l.quantite; p.centimes += l.quantite * centimes(l.prixUnitaire);
    }
    return cles.map((cle) => { const p = m.get(cle)!; return { cle, ventes: p.ventes.size, quantite: p.quantite, montant: p.centimes / 100 }; });
  };
  const parJour = serie(joursSerie, (l) => l.jour);
  const parMois = debut <= fin ? serie(mois(debut, fin), (l) => l.jour.slice(0, 7)) : [];

  // CA cumulé jour par jour (les ventes antérieures aux jours affichés sont incluses au départ)
  const premierAffiche = joursSerie[0];
  let cumul = lignes.filter((l) => premierAffiche !== undefined && l.jour < premierAffiche).reduce((s, l) => s + l.quantite * centimes(l.prixUnitaire), 0);
  const cumulParJour = parJour.map((p) => { cumul += centimes(p.montant); return { cle: p.cle, montant: cumul / 100 }; });

  // Par type
  const parType = TYPES_LIVRE.map((type) => {
    let quantite = 0, c = 0;
    for (const l of lignes) if (l.type === type) { quantite += l.quantite; c += l.quantite * centimes(l.prixUnitaire); }
    return { type, quantite, montant: c / 100 };
  });

  // Classement par LIVRE (deux livres de même nom restent distincts)
  const parLivre = new Map<number, LivreClasse & { c: number }>();
  for (const l of lignes) {
    const v = parLivre.get(l.livreId) ?? { id: l.livreId, nom: l.nom, quantite: 0, montant: 0, c: 0 };
    v.quantite += l.quantite; v.c += l.quantite * centimes(l.prixUnitaire);
    parLivre.set(l.livreId, v);
  }
  const fini = (v: LivreClasse & { c: number }): LivreClasse => ({ id: v.id, nom: v.nom, quantite: v.quantite, montant: v.c / 100 });
  const plusVendus = [...parLivre.values()].map(fini)
    .sort((x, y) => y.quantite - x.quantite || y.montant - x.montant || x.nom.localeCompare(y.nom) || x.id - y.id);
  const moinsVendus = livres
    .map((l) => { const v = parLivre.get(l.id); return { id: l.id, nom: l.nom, quantite: v?.quantite ?? 0, montant: v ? v.c / 100 : 0 }; })
    .sort((x, y) => x.quantite - y.quantite || x.montant - y.montant || x.nom.localeCompare(y.nom) || x.id - y.id);

  const alertesStock = livres.filter((l) => etatStockEntrepot(l.stock) !== "disponible")
    .sort((x, y) => x.stock - y.stock || x.nom.localeCompare(y.nom) || x.id - y.id);

  return {
    nombreLivres: livres.length, stockTotal, enRupture, stockFaible, disponibles: livres.length - enRupture - stockFaible,
    nombreVentes: ventes.size, quantiteVendue, chiffreAffaires: caCentimes / 100,
    parJour, joursTronques: toutJours.length > JOURS_MAX, parMois, cumulParJour, parType, plusVendus, moinsVendus, alertesStock,
  };
}

/* ------------------------------------------------------------------ */
/* Ventes et mouvements (historiques)                                  */
/* ------------------------------------------------------------------ */

export type LigneDetailVente = { livreId: number; nom: string; type: TypeLivre; quantite: number; prixUnitaire: number; total: number };
export type VenteEntrepot = { id: number; date: string; lignes: LigneDetailVente[]; quantite: number; total: number };

export type TypeMouvement = "entree" | "sortie" | "ajustement";
/** Filtre des mouvements par sens : entrées (stock +), ventes (sorties), corrections (ajustements −). */
export const SENS_MOUVEMENT = ["entrees", "ventes", "corrections"] as const;
export type SensMouvement = (typeof SENS_MOUVEMENT)[number];
export type MouvementEntrepot = { id: number; date: string; type: TypeMouvement; quantite: number; livreId: number; nom: string };

/** Vente de plusieurs livres de l'entrepôt (sans client ni PDF). */
export type LigneVenteMultiple = { livreId: number; quantite: string; prix: string };
export type CleErreurVenteMultiple = "noBooks" | "duplicateBook" | "quantityInvalid" | "priceInvalid" | "bookNotFound" | "stockInsufficient" | "generic";
export type ResultatVenteMultiple =
  | { statut: "succes"; venteId: number; livres: number; exemplaires: number; total: number }
  | { statut: "erreur"; erreur: CleErreurVenteMultiple; livreId?: number; stockActuel?: number };

/** Total d'une liste de lignes (quantité × prix), au centime. */
export const totalLignes = (lignes: { quantite: number; prixUnitaire: number }[]) =>
  arrondir(lignes.reduce((s, l) => s + l.quantite * centimes(l.prixUnitaire), 0) / 100);

/** Numéro de page lu dans l'URL (1 par défaut). */
export function lirePage(brut: unknown): number {
  const n = typeof brut === "string" && /^\d{1,6}$/.test(brut) ? Number(brut) : 1;
  return Math.max(1, n);
}
