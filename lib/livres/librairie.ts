import "server-only";
import { supabaseServer, urlPubliqueImage } from "@/lib/supabase/server";
import { calculerStatistiques } from "./statistiques";
import { lireSeuilsEspace } from "./seuils";
import { estPropriete, type Livre, type ProprieteLivre, type StatistiquesEspace, type TypeLivre, type VentesLivre } from "./types";

/*
 * Requêtes de l'espace « Ma librairie ».
 * Elles n'interrogent QUE les tables *_librairie : aucune donnée de
 * l'entrepôt ou des bibliothèques des autres ne peut s'y mélanger.
 */

type FiltreLivres = { type?: TypeLivre; propriete?: ProprieteLivre };

export async function listerLivresLibrairie(filtre: FiltreLivres = {}): Promise<Livre[]> {
  let requete = supabaseServer()
    .from("livres_librairie")
    .select("id, nom, type, edition, propriete, prix_vente, image_url, ajout_groupe, stock:stocks_librairie(quantite)")
    .eq("reserve_client", false) // exemplaires réservés aux clients : hors « Mes livres » / « Livres de commerce »
    .order("created_at", { ascending: false });
  if (filtre.type !== undefined) requete = requete.eq("type", filtre.type);
  if (filtre.propriete !== undefined) requete = requete.eq("propriete", filtre.propriete);
  const { data, error } = await requete;
  if (error) throw error;

  return data.map((l) => ({
    id: l.id,
    nom: l.nom,
    type: l.type,
    edition: l.edition,
    propriete: estPropriete(l.propriete) ? l.propriete : null,
    prixVente: Number(l.prix_vente),
    imageUrl: urlPubliqueImage(l.image_url),
    stock: l.stock?.quantite ?? 0,
    ajoutGroupe: l.ajout_groupe,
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

/**
 * Chiffres de tout l'espace, à partir des livres déjà chargés (stock normal).
 * Ventes et chiffre d'affaires : TOUTES les ventes réelles de l'espace, y compris
 * les ventes aux clients (achats pour clients), chacune comptée une fois.
 */
export async function statistiquesLibrairie(livres: Livre[], ventes: Map<number, VentesLivre>): Promise<StatistiquesEspace> {
  const db = supabaseServer();
  const [achats, ventesEnregistrees, { seuils }] = await Promise.all([
    db.from("achats_librairie").select("id", { count: "exact", head: true }),
    db.from("ventes_librairie").select("id", { count: "exact", head: true }),
    lireSeuilsEspace("librairie"),
  ]);
  if (achats.error) throw achats.error;
  if (ventesEnregistrees.error) throw ventesEnregistrees.error;
  let exemplairesVendus = 0, chiffreAffaires = 0;
  for (const v of ventes.values()) { exemplairesVendus += v.exemplaires; chiffreAffaires += v.montant; }
  return {
    ...calculerStatistiques(livres, ventes, seuils),
    exemplairesVendus,
    chiffreAffaires: Math.round(chiffreAffaires * 100) / 100,
    nombreAchats: achats.count ?? 0,
    nombreVentes: ventesEnregistrees.count ?? 0,
  };
}

