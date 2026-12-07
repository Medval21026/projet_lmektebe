import type { ProprieteLivre, TypeLivre } from "@/lib/livres/types";

/**
 * URL de « Mes livres » : section (Mes livres par défaut, ou livres de commerce),
 * type éventuel et recherche par nom éventuelle. Utilisable côté client et serveur.
 */
export function cheminLivres(type?: TypeLivre | null, propriete?: ProprieteLivre | null, recherche?: string | null): string {
  const params = new URLSearchParams();
  if (propriete === "achete") params.set("propriete", propriete); // « Mes livres » = section par défaut
  if (type) params.set("type", type);
  const q = recherche?.trim();
  if (q) params.set("q", q);
  const requete = params.toString();
  return requete ? `/librairie/livres?${requete}` : "/librairie/livres";
}
