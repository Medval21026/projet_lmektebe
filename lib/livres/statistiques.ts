import type { Livre, StatistiquesLivres, VentesLivre } from "./types";

/**
 * Calcule les chiffres d'un ensemble de livres d'UN espace (déjà filtrés par
 * l'appelant : tout l'espace, ou une seule catégorie).
 * `ventes` : ventes cumulées par id de livre, issues des lignes de vente du même espace.
 */
export function calculerStatistiques(livres: Livre[], ventes: Map<number, VentesLivre>): StatistiquesLivres {
  const stats: StatistiquesLivres = { nombreLivres: 0, exemplaires: 0, valeurStock: 0, enRupture: 0, exemplairesVendus: 0, chiffreAffaires: 0 };
  for (const livre of livres) {
    stats.nombreLivres += 1;
    stats.exemplaires += livre.stock;
    stats.valeurStock += livre.stock * livre.prixVente;
    if (livre.stock === 0) stats.enRupture += 1;
    const v = ventes.get(livre.id);
    if (v) {
      stats.exemplairesVendus += v.exemplaires;
      stats.chiffreAffaires += v.montant;
    }
  }
  stats.valeurStock = Math.round(stats.valeurStock * 100) / 100;
  stats.chiffreAffaires = Math.round(stats.chiffreAffaires * 100) / 100;
  return stats;
}
