/*
 * Rapports de ventes de Ma librairie : périodes, calculs et types partagés
 * (serveur et navigateur). Aucune donnée n'est stockée ici : les chiffres sont
 * recalculés à partir des lignes de vente réellement enregistrées.
 */

/** Fuseau de la Mauritanie : les jours commencent et finissent à l'heure locale. */
export const FUSEAU = "Africa/Nouakchott";
/**
 * Taille maximale d'un rapport PDF (identique au bucket « rapports »).
 * Environ 4 500 livres vendus différents ; le PDF est envoyé directement au
 * bucket (adresse signée), il ne passe pas par le serveur de l'application.
 */
export const RAPPORT_TAILLE_MAX = 50 * 1024 * 1024;
/** Une période ne peut pas dépasser 10 ans (protège le serveur). */
export const PERIODE_JOURS_MAX = 3660;

const arrondir = (n: number) => Math.round(n * 100) / 100;

/* ---------- Dates (AAAA-MM-JJ) ---------- */

const FORMAT_JOUR = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Date AAAA-MM-JJ valide (le 31/02 est refusé). */
export function jourValide(jour: unknown): jour is string {
  if (typeof jour !== "string") return false;
  const m = FORMAT_JOUR.exec(jour);
  if (!m) return false;
  const [a, mo, j] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (a < 2000 || a > 2100) return false;
  const d = new Date(Date.UTC(a, mo - 1, j));
  return d.getUTCFullYear() === a && d.getUTCMonth() === mo - 1 && d.getUTCDate() === j;
}

/** Jour suivant (AAAA-MM-JJ). */
export function jourSuivant(jour: string): string {
  const [a, m, j] = jour.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, j + 1)).toISOString().slice(0, 10);
}

/** Nombre de jours de la période, début et fin compris. */
export function nombreJours(debut: string, fin: string): number {
  const ms = (j: string) => { const [a, m, d] = j.split("-").map(Number); return Date.UTC(a, m - 1, d); };
  return Math.round((ms(fin) - ms(debut)) / 86_400_000) + 1;
}

/** Premier et dernier jour d'un mois (mois 1 à 12). */
export function periodeDuMois(annee: number, mois: number): { debut: string; fin: string } {
  const debut = new Date(Date.UTC(annee, mois - 1, 1)).toISOString().slice(0, 10);
  const fin = new Date(Date.UTC(annee, mois, 0)).toISOString().slice(0, 10);
  return { debut, fin };
}

export type ErreurPeriode = "periodInvalid" | "periodOrder" | "periodTooLong";

/** Vérifie une période choisie par l'utilisateur. */
export function verifierPeriode(debut: unknown, fin: unknown): ErreurPeriode | null {
  if (!jourValide(debut) || !jourValide(fin)) return "periodInvalid";
  if (fin < debut) return "periodOrder";
  if (nombreJours(debut, fin) > PERIODE_JOURS_MAX) return "periodTooLong";
  return null;
}

/** Décalage (ms) du fuseau par rapport à UTC à un instant donné. */
function decalage(instant: number, fuseau: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: fuseau, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
  }).formatToParts(new Date(instant));
  const v = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(v("year"), v("month") - 1, v("day"), v("hour"), v("minute"), v("second")) - Math.floor(instant / 1000) * 1000;
}

/** Instant (UTC) où commence le jour donné à l'heure locale du fuseau. */
export function debutDuJour(jour: string, fuseau = FUSEAU): Date {
  const [a, m, j] = jour.split("-").map(Number);
  const minuitUtc = Date.UTC(a, m - 1, j);
  let t = minuitUtc - decalage(minuitUtc, fuseau);
  t = minuitUtc - decalage(t, fuseau); // second passage : changement d'heure éventuel
  return new Date(t);
}

/**
 * Bornes d'une période pour la requête : du début du jour de début (inclus)
 * au début du jour qui suit la fin (exclu) : toute la journée de fin est comprise.
 */
export function bornesPeriode(debut: string, fin: string, fuseau = FUSEAU): { depuis: string; avant: string } {
  return { depuis: debutDuJour(debut, fuseau).toISOString(), avant: debutDuJour(jourSuivant(fin), fuseau).toISOString() };
}

/** Nom du PDF : exactement « AAAA-MM-JJ - AAAA-MM-JJ.pdf ». */
export const nomFichierRapport = (debut: string, fin: string) => `${debut} - ${fin}.pdf`;
/** Chemin dans le bucket (sans espaces). */
export const cheminRapport = (debut: string, fin: string) => `${debut}_${fin}.pdf`;

/* ---------- Calculs ---------- */

/** Une ligne de vente réellement enregistrée (details_ventes_librairie). */
export type LigneVenteRapport = { venteId: number; livreId: number; nom: string; quantite: number; prixUnitaire: number };

export type LivreRapport = {
  livreId: number;
  nom: string;
  quantite: number;
  chiffreAffaires: number;
  /** Prix moyen pondéré : chiffre d'affaires / quantité */
  prixMoyen: number;
};

export type Rapport = {
  debut: string;
  fin: string;
  chiffreAffaires: number;
  /** Ventes distinctes : une vente de plusieurs livres compte une fois (enregistré, non affiché) */
  transactions: number;
  quantite: number;
  livresDifferents: number;
  /** Une ligne par livre vendu (identifiant), du plus gros chiffre d'affaires au plus petit ; aucune limite */
  livres: LivreRapport[];
};

/** Calcule le rapport d'une période à partir de TOUTES ses lignes de vente. */
export function calculerRapport(debut: string, fin: string, lignes: LigneVenteRapport[]): Rapport {
  const parLivre = new Map<number, { nom: string; quantite: number; montant: number }>();
  const ventes = new Set<number>();
  // Montants en centimes entiers : pas d'erreur d'arrondi en additionnant
  let total = 0, quantite = 0;
  for (const l of lignes) {
    ventes.add(l.venteId);
    const centimes = Math.round(l.quantite * l.prixUnitaire * 100);
    total += centimes;
    quantite += l.quantite;
    const livre = parLivre.get(l.livreId) ?? { nom: l.nom, quantite: 0, montant: 0 };
    livre.quantite += l.quantite;
    livre.montant += centimes;
    parLivre.set(l.livreId, livre);
  }

  const livres: LivreRapport[] = [...parLivre].map(([livreId, l]) => ({
    livreId,
    nom: l.nom,
    quantite: l.quantite,
    chiffreAffaires: l.montant / 100,
    prixMoyen: l.quantite > 0 ? arrondir(l.montant / 100 / l.quantite) : 0,
  }));
  livres.sort((a, b) => b.chiffreAffaires - a.chiffreAffaires || b.quantite - a.quantite || a.nom.localeCompare(b.nom) || a.livreId - b.livreId);

  return { debut, fin, chiffreAffaires: total / 100, transactions: ventes.size, quantite, livresDifferents: livres.length, livres };
}

/* ---------- Échanges avec l'interface ---------- */

/** Rapport déjà généré (section Rapports). */
export type DocumentRapport = {
  id: number;
  debut: string;
  fin: string;
  chiffreAffaires: number;
  quantite: number;
  dateGeneration: string;
};

export type ResultatPreparation =
  | { statut: "succes"; rapport: Rapport; existe: boolean }
  | { statut: "erreur"; erreur: ErreurPeriode | "generic" };

export type ResultatSuppression = { statut: "succes" } | { statut: "erreur"; erreur: "notFound" | "generic" };

export type CleErreurEnregistrement = ErreurPeriode | "exists" | "pdfInvalid" | "pdfTooLarge" | "generic";
/** Adresse signée (valable pour ce seul fichier) où le navigateur envoie le PDF. */
export type ResultatEnvoi =
  | { statut: "succes"; url: string }
  | { statut: "erreur"; erreur: CleErreurEnregistrement };
export type ResultatEnregistrement =
  | { statut: "succes"; id: number }
  | { statut: "erreur"; erreur: CleErreurEnregistrement };
