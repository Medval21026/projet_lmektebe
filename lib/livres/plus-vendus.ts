import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { bornesJour, classerLivresVendus, type LivreVendu } from "./plus-vendus-types";

/**
 * Livres les plus vendus aujourd'hui dans « Ma librairie » (lecture seule des
 * tables *_librairie : ni Entrepôt ni bibliothèques des autres).
 */
export async function livresPlusVendusAujourdhui(maintenant: Date = new Date()): Promise<LivreVendu[]> {
  const { debut, fin } = bornesJour(maintenant);
  const { data, error } = await supabaseServer()
    .from("details_ventes_librairie")
    .select("quantite, prix_unitaire, livre:livres_librairie(nom), vente:ventes_librairie!inner(date_vente)")
    .gte("vente.date_vente", debut.toISOString())
    .lt("vente.date_vente", fin.toISOString());
  if (error) throw error;
  return classerLivresVendus(data.map((l) => ({ nom: l.livre?.nom ?? "", quantite: l.quantite, prixUnitaire: Number(l.prix_unitaire) })));
}
