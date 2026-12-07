/*
 * « Livres les plus vendus » d'aujourd'hui (Ma librairie) : calculs purs.
 * Quantités = somme des lignes de vente réellement enregistrées aujourd'hui
 * (journée de Nouakchott) ; une vente par groupe apporte chacune de ses lignes
 * une seule fois. Les livres de même nom (casse et espaces ignorés) sont regroupés.
 */

export const FUSEAU_LIBRAIRIE = "Africa/Nouakchott";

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

export type LivreVendu = { nom: string; quantite: number; montant: number };

/** Classe les lignes de vente : du plus vendu au moins vendu (puis montant, puis nom). */
export function classerLivresVendus(lignes: { nom: string; quantite: number; prixUnitaire: number }[]): LivreVendu[] {
  const livres = new Map<string, LivreVendu>();
  for (const l of lignes) {
    const nom = l.nom.trim().replace(/\s+/g, " ");
    const cle = nom.toLowerCase();
    const livre = livres.get(cle) ?? { nom, quantite: 0, montant: 0 };
    livre.quantite += l.quantite;
    livre.montant += l.quantite * l.prixUnitaire;
    livres.set(cle, livre);
  }
  return [...livres.values()]
    .map((l) => ({ ...l, montant: Math.round(l.montant * 100) / 100 }))
    .sort((x, y) => y.quantite - x.quantite || y.montant - x.montant || x.nom.localeCompare(y.nom));
}
