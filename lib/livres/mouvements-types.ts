/*
 * Dernier mouvement de stock d'un livre (fenêtres « Quantité ») : calculs purs.
 * Variation signée : + = le stock a augmenté, - = il a diminué.
 */

export type TypeMouvement = "entree" | "sortie" | "ajustement";

/** Variation du stock produite par un mouvement (sortie = diminution). */
export const variationMouvement = (type: TypeMouvement, quantite: number): number =>
  type === "sortie" ? -Math.abs(quantite) : type === "entree" ? Math.abs(quantite) : quantite;

/** « +2 » / « -5 » (chiffres latins, signe toujours affiché). */
export const texteVariation = (variation: number): string =>
  `${variation > 0 ? "+" : variation < 0 ? "-" : ""}${Math.abs(variation)}`;
