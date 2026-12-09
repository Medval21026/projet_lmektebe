import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { variationMouvement } from "./mouvements-types";

export type SystemeStock = "entrepot" | "librairie" | "autres";

/**
 * Variation du DERNIER mouvement d'un livre, dans SON système uniquement
 * (entrepôt, Ma librairie ou bibliothèques partenaires) ; null si aucun mouvement.
 * Lecture seule : rien n'est modifié.
 */
export async function dernierMouvement(systeme: SystemeStock, livreId: number): Promise<number | null> {
  if (!Number.isSafeInteger(livreId) || livreId < 1) return null;
  const { data, error } = await supabaseServer()
    .from("mouvements_stock")
    .select("type_mouvement, quantite")
    .eq("systeme", systeme)
    .eq("livre_id", livreId)
    .order("date_mouvement", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? variationMouvement(data.type_mouvement, data.quantite) : null;
}
