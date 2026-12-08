/*
 * Format monétaire unique de DAR AL-TAYSIR (client, serveur et PDF).
 * Nombre entier (décimales supprimées, sans les arrondir), sans séparateur de
 * milliers, chiffres latins, puis l'unité : « أ ج » (nouvelle ouguiya) en
 * arabe, « MRU » en français. Ex. 37300 أ ج · 1500 MRU · 100.50 -> 100.
 * Affichage seulement : les valeurs enregistrées et les calculs ne changent pas.
 */

/** Abréviation de la nouvelle ouguiya selon la langue. */
export function uniteMonnaie(locale: string): string {
  return locale === "ar" ? "أ ج" : "MRU";
}

/** Montant affiché : entier sans séparateur + unité (« 37300 أ ج »). */
export function formaterMontant(n: number, locale: string): string {
  const entier = Math.trunc(Number.isFinite(n) ? n : 0);
  return `${entier === 0 ? 0 : entier} ${uniteMonnaie(locale)}`;
}
