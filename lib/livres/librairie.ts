import "server-only";
import { supabaseServer, urlPubliqueImage } from "@/lib/supabase/server";
import type { Categorie, Livre, StatistiquesEspace } from "./types";

/*
 * Requêtes de l'espace « Ma librairie ».
 * Elles n'interrogent QUE les tables *_librairie : aucune donnée de
 * l'entrepôt ou des bibliothèques des autres ne peut s'y mélanger.
 */

export async function listerLivresLibrairie(): Promise<Livre[]> {
  const { data, error } = await supabaseServer()
    .from("livres_librairie")
    .select("id, nom, type, prix_vente, image_url, categorie:categories_librairie!inner(id, nom_ar, nom_fr), stock:stocks_librairie(quantite)")
    .order("created_at", { ascending: false });
  if (error) throw error;

  return data.map((l) => ({
    id: l.id,
    nom: l.nom,
    type: l.type,
    prixVente: Number(l.prix_vente),
    imageUrl: urlPubliqueImage(l.image_url),
    categorie: { id: l.categorie.id, nomAr: l.categorie.nom_ar, nomFr: l.categorie.nom_fr },
    stock: l.stock?.quantite ?? 0,
  }));
}

export async function statistiquesLibrairie(): Promise<StatistiquesEspace> {
  const db = supabaseServer();
  const [livres, achats] = await Promise.all([
    db.from("livres_librairie").select("id", { count: "exact", head: true }),
    db.from("achats_librairie").select("id", { count: "exact", head: true }),
  ]);
  if (livres.error) throw livres.error;
  if (achats.error) throw achats.error;
  return { nombreLivres: livres.count ?? 0, nombreAchats: achats.count ?? 0 };
}

/** Catégories de « Ma librairie » uniquement (table categories_librairie). */
export async function listerCategoriesLibrairie(): Promise<Categorie[]> {
  const { data, error } = await supabaseServer().from("categories_librairie").select("id, nom_ar, nom_fr").order("id");
  if (error) throw error;
  return data.map((c) => ({ id: c.id, nomAr: c.nom_ar, nomFr: c.nom_fr }));
}
