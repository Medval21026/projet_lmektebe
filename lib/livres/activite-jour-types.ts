/*
 * Activité du jour de « Ma librairie » pour les graphiques : calculs purs (sans
 * accès à la base), à partir des ventes et achats réellement enregistrés.
 *
 * - Une vente = une transaction, quel que soit son nombre de livres (une vente par
 *   groupe est une seule vente : elle n'est jamais comptée deux fois).
 * - Type d'une vente : « par groupe » si elle est liée à ventes_groupe_librairie ;
 *   « au client » (achat pour client) si elle porte sur le livre réservé d'une
 *   demande, à une date où la demande était encore suivie ; sinon « normale ».
 *   Une demande seule n'est jamais une vente : seule la vente enregistrée compte.
 * - Montant d'une vente : Σ quantité × prix réellement appliqué.
 * - Achats : Σ quantité × prix d'achat unitaire des lignes d'achat.
 * Ventes et achats ne peuvent pas être annulés dans le système ; les ajustements
 * de quantité ne sont ni des ventes ni des achats (non lus).
 */

export const FUSEAU_LIBRAIRIE = "Africa/Nouakchott";

const arrondir = (n: number) => Math.round(n * 100) / 100;

function partiesDate(instant: Date, fuseau: string) {
  const parties = new Intl.DateTimeFormat("en-US", {
    timeZone: fuseau, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(instant);
  const v = (type: string) => Number(parties.find((p) => p.type === type)?.value);
  return { annee: v("year"), mois: v("month"), jour: v("day"), heure: v("hour") % 24, minute: v("minute"), seconde: v("second") };
}

/** Instant UTC du minuit local (mois 1-12) dans `fuseau`, changement d'heure compris. */
function minuitLocal(annee: number, mois: number, jour: number, fuseau: string): Date {
  const naif = Date.UTC(annee, mois - 1, jour);
  const decalage = (instant: number) => {
    const p = partiesDate(new Date(instant), fuseau);
    return Date.UTC(p.annee, p.mois - 1, p.jour, p.heure, p.minute, p.seconde) - instant;
  };
  let instant = naif - decalage(naif);
  instant = naif - decalage(instant);
  return new Date(instant);
}

/** Début (inclus) et fin (exclue) de la journée en cours dans le fuseau de la librairie. */
export function bornesJour(maintenant: Date = new Date(), fuseau: string = FUSEAU_LIBRAIRIE): { debut: Date; fin: Date } {
  const p = partiesDate(maintenant, fuseau);
  const lendemain = new Date(Date.UTC(p.annee, p.mois - 1, p.jour + 1)); // gère fin de mois / d'année
  return {
    debut: minuitLocal(p.annee, p.mois, p.jour, fuseau),
    fin: minuitLocal(lendemain.getUTCFullYear(), lendemain.getUTCMonth() + 1, lendemain.getUTCDate(), fuseau),
  };
}

/** Heure locale (0-23) d'un instant dans le fuseau de la librairie. */
export const heureLocale = (date: string | Date, fuseau: string = FUSEAU_LIBRAIRIE) => partiesDate(new Date(date), fuseau).heure;

// ---------------- Données lues dans la base (déjà converties) ----------------

export type VenteJour = {
  id: number;
  date: string;
  lignes: { livreId: number; nom: string; quantite: number; prixUnitaire: number }[];
  /** Liée à une vente par groupe */
  groupe: boolean;
};

export type AchatJour = { id: number; date: string; lignes: { quantite: number; prixAchat: number }[] };

/** Demande d'achat pour client dont le livre réservé a été vendu aujourd'hui. */
export type DemandeLivreReserve = {
  livreId: number;
  /** Annulation ou clôture : les ventes postérieures ne sont plus des ventes au client */
  finSuivi: string | null;
};

// ---------------- Résultat ----------------

export type TypeVente = "normale" | "groupe" | "client";
export const TYPES_VENTE: TypeVente[] = ["normale", "groupe", "client"];

export type HeureActivite = {
  heure: number;
  montantVentes: number;
  ventes: number;
  achats: number;
  livresVendus: number;
  livresAchetes: number;
};

export type TableauJour = {
  indicateurs: { chiffreAffaires: number; transactions: number; livresVendus: number; totalAchats: number; nombreAchats: number; livresAchetes: number };
  /** Les 24 heures de la journée (0 à 23) */
  heures: HeureActivite[];
  /** Les 3 types, dans l'ordre de TYPES_VENTE (montant 0 si aucun) */
  parType: { type: TypeVente; montant: number; ventes: number }[];
  /** Livres vendus, du plus vendu au moins vendu (même nom = même livre) */
  livres: { nom: string; quantite: number; montant: number }[];
};

export function calculerTableauJour(donnees: {
  ventes: VenteJour[];
  achats: AchatJour[];
  demandes: DemandeLivreReserve[];
  fuseau?: string;
}): TableauJour {
  const fuseau = donnees.fuseau ?? FUSEAU_LIBRAIRIE;
  const heures: HeureActivite[] = Array.from({ length: 24 }, (_, heure) => ({ heure, montantVentes: 0, ventes: 0, achats: 0, livresVendus: 0, livresAchetes: 0 }));
  const parType = new Map<TypeVente, { montant: number; ventes: number }>(TYPES_VENTE.map((t) => [t, { montant: 0, ventes: 0 }]));
  const livres = new Map<string, { nom: string; quantite: number; montant: number }>();
  const indicateurs = { chiffreAffaires: 0, transactions: 0, livresVendus: 0, totalAchats: 0, nombreAchats: 0, livresAchetes: 0 };

  for (const v of donnees.ventes) {
    if (v.lignes.length === 0) continue;
    let quantite = 0, montant = 0;
    for (const l of v.lignes) {
      quantite += l.quantite;
      montant += l.quantite * l.prixUnitaire;
      const cle = l.nom.trim().replace(/\s+/g, " ").toLowerCase();
      const livre = livres.get(cle) ?? { nom: l.nom.trim(), quantite: 0, montant: 0 };
      livre.quantite += l.quantite;
      livre.montant += l.quantite * l.prixUnitaire;
      livres.set(cle, livre);
    }
    const auClient = donnees.demandes.some((d) =>
      v.lignes.some((l) => l.livreId === d.livreId) && (d.finSuivi === null || Date.parse(v.date) <= Date.parse(d.finSuivi)));
    const type: TypeVente = v.groupe ? "groupe" : auClient ? "client" : "normale";
    const t = parType.get(type)!;
    t.montant += montant;
    t.ventes += 1;

    const h = heures[heureLocale(v.date, fuseau)];
    h.montantVentes += montant;
    h.ventes += 1;
    h.livresVendus += quantite;
    indicateurs.chiffreAffaires += montant;
    indicateurs.transactions += 1;
    indicateurs.livresVendus += quantite;
  }

  for (const a of donnees.achats) {
    if (a.lignes.length === 0) continue;
    let quantite = 0, montant = 0;
    for (const l of a.lignes) {
      quantite += l.quantite;
      montant += l.quantite * l.prixAchat;
    }
    const h = heures[heureLocale(a.date, fuseau)];
    h.achats += 1;
    h.livresAchetes += quantite;
    indicateurs.totalAchats += montant;
    indicateurs.nombreAchats += 1;
    indicateurs.livresAchetes += quantite;
  }

  for (const h of heures) h.montantVentes = arrondir(h.montantVentes);
  indicateurs.chiffreAffaires = arrondir(indicateurs.chiffreAffaires);
  indicateurs.totalAchats = arrondir(indicateurs.totalAchats);
  return {
    indicateurs,
    heures,
    parType: TYPES_VENTE.map((type) => ({ type, montant: arrondir(parType.get(type)!.montant), ventes: parType.get(type)!.ventes })),
    livres: [...livres.values()]
      .map((l) => ({ ...l, montant: arrondir(l.montant) }))
      .sort((x, y) => y.quantite - x.quantite || y.montant - x.montant || x.nom.localeCompare(y.nom)),
  };
}
