import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { classerLivresVendus, type LivreVendu } from "./plus-vendus-types";

const TAILLE_PAGE = 1000;

/**
 * Livres les plus vendus de « Ma librairie » depuis le début (lecture seule des
 * tables *_librairie : ni Entrepôt ni bibliothèques des autres). Lecture par pages
 * de 1000 lignes, pour ne rien perdre au-delà de la limite de l'API.
 */
export async function livresPlusVendus(): Promise<LivreVendu[]> {
  const db = supabaseServer();
  const lignes: { nom: string; quantite: number; prixUnitaire: number }[] = [];
  for (let debut = 0; ; debut += TAILLE_PAGE) {
    const { data, error } = await db
      .from("details_ventes_librairie")
      .select("quantite, prix_unitaire, livre:livres_librairie(nom)")
      .order("id")
      .range(debut, debut + TAILLE_PAGE - 1);
    if (error) throw error;
    for (const l of data) lignes.push({ nom: l.livre?.nom ?? "", quantite: l.quantite, prixUnitaire: Number(l.prix_unitaire) });
    if (data.length < TAILLE_PAGE) break;
  }
  return classerLivresVendus(lignes);
}
