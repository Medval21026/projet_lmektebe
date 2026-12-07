import "server-only";
import { supabaseServer, urlPubliqueImage } from "@/lib/supabase/server";
import { calculerStatistiques } from "./statistiques";
import type { Categorie, Livre, StatistiquesEspace, TypeLivre, VentesLivre } from "./types";

/*
 * Requêtes de l'espace « Ma librairie ».
 * Elles n'interrogent QUE les tables *_librairie : aucune donnée de
 * l'entrepôt ou des bibliothèques des autres ne peut s'y mélanger.
 */

type FiltreLivres = { categorieId?: number; type?: TypeLivre };

export async function listerLivresLibrairie(filtre: FiltreLivres = {}): Promise<Livre[]> {
  let requete = supabaseServer()
    .from("livres_librairie")
    .select("id, nom, type, edition, prix_vente, image_url, categorie:categories_librairie!inner(id, nom_ar, nom_fr), stock:stocks_librairie(quantite)")
    .order("created_at", { ascending: false });
  if (filtre.categorieId !== undefined) requete = requete.eq("categorie_id", filtre.categorieId);
  if (filtre.type !== undefined) requete = requete.eq("type", filtre.type);
  const { data, error } = await requete;
  if (error) throw error;

  return data.map((l) => ({
    id: l.id,
    nom: l.nom,
    type: l.type,
    edition: l.edition,
    prixVente: Number(l.prix_vente),
    imageUrl: urlPubliqueImage(l.image_url),
    categorie: { id: l.categorie.id, nomAr: l.categorie.nom_ar, nomFr: l.categorie.nom_fr },
    stock: l.stock?.quantite ?? 0,
  }));
}

/** Ventes cumulées par livre (lignes de vente de « Ma librairie »). */
export async function ventesParLivreLibrairie(): Promise<Map<number, VentesLivre>> {
  const { data, error } = await supabaseServer().from("details_ventes_librairie").select("livre_id, quantite, prix_unitaire");
  if (error) throw error;
  const ventes = new Map<number, VentesLivre>();
  for (const ligne of data) {
    const v = ventes.get(ligne.livre_id) ?? { exemplaires: 0, montant: 0 };
    v.exemplaires += ligne.quantite;
    v.montant += ligne.quantite * Number(ligne.prix_unitaire);
    ventes.set(ligne.livre_id, v);
  }
  return ventes;
}

/** Chiffres de tout l'espace, à partir des livres déjà chargés. */
export async function statistiquesLibrairie(livres: Livre[], ventes: Map<number, VentesLivre>): Promise<StatistiquesEspace> {
  const db = supabaseServer();
  const [achats, ventesEnregistrees] = await Promise.all([
    db.from("achats_librairie").select("id", { count: "exact", head: true }),
    db.from("ventes_librairie").select("id", { count: "exact", head: true }),
  ]);
  if (achats.error) throw achats.error;
  if (ventesEnregistrees.error) throw ventesEnregistrees.error;
  return { ...calculerStatistiques(livres, ventes), nombreAchats: achats.count ?? 0, nombreVentes: ventesEnregistrees.count ?? 0 };
}

/** Catégories de « Ma librairie » uniquement (table categories_librairie). */
export async function listerCategoriesLibrairie(): Promise<Categorie[]> {
  const { data, error } = await supabaseServer().from("categories_librairie").select("id, nom_ar, nom_fr").order("id");
  if (error) throw error;
  return data.map((c) => ({ id: c.id, nomAr: c.nom_ar, nomFr: c.nom_fr }));
}
