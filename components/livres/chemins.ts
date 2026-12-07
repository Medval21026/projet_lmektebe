import type { EtatStock, ProprieteLivre, TypeLivre } from "@/lib/livres/types";

/**
 * URL de « Mes livres » : section (Mes livres par défaut, ou livres de commerce),
 * type, état du stock (rupture / stock faible) et recherche par nom, tous facultatifs.
 * Utilisable côté client et serveur.
 */
export function cheminLivres(type?: TypeLivre | null, propriete?: ProprieteLivre | null, recherche?: string | null, stock?: EtatStock | null): string {
  const params = new URLSearchParams();
  if (propriete === "achete") params.set("propriete", propriete); // « Mes livres » = section par défaut
  if (type) params.set("type", type);
  if (stock) params.set("stock", stock);
  const q = recherche?.trim();
  if (q) params.set("q", q);
  const requete = params.toString();
  return requete ? `/librairie/livres?${requete}` : "/librairie/livres";
}
