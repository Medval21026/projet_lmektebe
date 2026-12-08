import "server-only";
import { supabaseServer, urlPubliqueImage } from "@/lib/supabase/server";
import type { Livre } from "./types";
import type { BibliothequeAutre, StatistiquesBibliotheque } from "./autres-types";

/*
 * Lecture de l'espace « Bibliothèques des autres » (tables *_autres).
 * Tout est filtré par l'identifiant de la bibliothèque : ses livres, ses
 * dépôts, ses ventes et ses commissions ne se mélangent jamais avec ceux
 * d'une autre bibliothèque. Ma librairie et l'Entrepôt ne sont jamais lus ici.
 */

const arrondir = (n: number) => Math.round(n * 100) / 100;

function versBibliotheque(b: { id: number; nom: string; telephone: string | null; pourcentage_commission: number; logo_url: string | null; livres?: { count: number }[] }): BibliothequeAutre {
  return {
    id: b.id,
    nom: b.nom,
    telephone: b.telephone,
    commission: Number(b.pourcentage_commission),
    logoUrl: urlPubliqueImage(b.logo_url),
    nombreLivres: b.livres?.[0]?.count ?? 0,
  };
}

export async function listerBibliothequesAutres(): Promise<BibliothequeAutre[]> {
  const { data, error } = await supabaseServer()
    .from("bibliotheques_autres")
    .select("id, nom, telephone, pourcentage_commission, logo_url, livres:livres_autres(count)")
    .order("nom");
  if (error) throw error;
  return data.map(versBibliotheque);
}

export async function lireBibliothequeAutres(id: number): Promise<BibliothequeAutre | null> {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const { data, error } = await supabaseServer()
    .from("bibliotheques_autres")
    .select("id, nom, telephone, pourcentage_commission, logo_url, livres:livres_autres(count)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? versBibliotheque(data) : null;
}

/** Livres de CETTE bibliothèque, avec leur stock (les plus récents d'abord). */
export async function listerLivresBibliotheque(bibliothequeId: number): Promise<Livre[]> {
  const { data, error } = await supabaseServer()
    .from("livres_autres")
    .select("id, nom, type, edition, prix_vente, image_url, stock:stocks_autres(quantite)")
    .eq("bibliotheque_id", bibliothequeId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map((l) => ({
    id: l.id,
    nom: l.nom,
    type: l.type,
    edition: l.edition,
    prixVente: Number(l.prix_vente),
    imageUrl: urlPubliqueImage(l.image_url),
    stock: l.stock?.quantite ?? 0,
  }));
}

/** Statistiques de CETTE bibliothèque uniquement (dépôts, ventes, commissions figées). */
export async function statistiquesBibliotheque(bibliothequeId: number, livres: Livre[]): Promise<StatistiquesBibliotheque> {
  const db = supabaseServer();
  const [depots, ventes, reglements] = await Promise.all([
    db.from("details_depots_autres").select("quantite").eq("bibliotheque_id", bibliothequeId),
    db.from("details_ventes_livres_autres")
      .select("livre_id, quantite, montant_total, montant_commission, montant_proprietaire")
      .eq("bibliotheque_id", bibliothequeId),
    db.from("reglements_bibliotheques_autres").select("montant").eq("bibliotheque_id", bibliothequeId),
  ]);
  if (depots.error) throw depots.error;
  if (ventes.error) throw ventes.error;
  if (reglements.error) throw reglements.error;

  const noms = new Map(livres.map((l) => [l.id, l.nom]));
  const parLivre = new Map<number, { nom: string; quantite: number; montant: number }>();
  let vendue = 0, ca = 0, commission = 0, part = 0;
  for (const v of ventes.data) {
    vendue += v.quantite;
    ca += Number(v.montant_total);
    commission += Number(v.montant_commission);
    part += Number(v.montant_proprietaire);
    const l = parLivre.get(v.livre_id) ?? { nom: noms.get(v.livre_id) ?? `#${v.livre_id}`, quantite: 0, montant: 0 };
    l.quantite += v.quantite;
    l.montant += Number(v.montant_total);
    parLivre.set(v.livre_id, l);
  }
  return {
    livresDifferents: livres.length,
    quantiteDeposee: depots.data.reduce((s, d) => s + d.quantite, 0),
    quantiteVendue: vendue,
    quantiteRestante: livres.reduce((s, l) => s + l.stock, 0),
    chiffreAffaires: arrondir(ca),
    commission: arrondir(commission),
    montantBibliotheque: arrondir(part),
    totalRegle: arrondir(reglements.data.reduce((s, r) => s + Number(r.montant), 0)),
    plusVendus: [...parLivre.values()]
      .map((l) => ({ ...l, montant: arrondir(l.montant) }))
      .sort((a, b) => b.quantite - a.quantite || b.montant - a.montant || a.nom.localeCompare(b.nom)),
  };
}
