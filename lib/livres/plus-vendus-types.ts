/*
 * « Livres les plus vendus » de Ma librairie, depuis le début : calculs purs.
 * Quantités = somme de toutes les lignes de vente réellement enregistrées (une
 * vente par groupe apporte chacune de ses lignes une seule fois). Les livres de
 * même nom (casse et espaces ignorés) sont regroupés.
 */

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
