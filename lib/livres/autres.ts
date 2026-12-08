import "server-only";
import { supabaseServer, urlPubliqueImage } from "@/lib/supabase/server";
import type { Livre } from "./types";
import type { BibliothequeAutre, StatistiquesBibliotheque } from "./autres-types";
import { lignesVentePeriode, periodeEnCours } from "./reglements";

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
  // Période en cours : depuis le dernier règlement (sinon depuis la création).
  // Les ventes déjà réglées ne sont pas effacées : elles ne comptent plus dans les
  // statistiques de ventes de la période. Le stock et les dépôts ne changent pas.
  const periode = await periodeEnCours(bibliothequeId);
  if (!periode) throw new Error(`Bibliothèque ${bibliothequeId} introuvable`);
  const [depots, vendues, ventes] = await Promise.all([
    db.from("details_depots_autres").select("quantite").eq("bibliotheque_id", bibliothequeId),
    // Quantités déjà réglées : chaque vente passée est couverte par exactement un règlement
    db.from("reglements_bibliotheques_autres").select("quantite_vendue").eq("bibliotheque_id", bibliothequeId).not("derniere_ligne_vente_id", "is", null),
    lignesVentePeriode(bibliothequeId, periode.depuisLigne),
  ]);
  if (depots.error) throw depots.error;
  if (vendues.error) throw vendues.error;

  const noms = new Map(livres.map((l) => [l.id, l.nom]));
  const parLivre = new Map<number, { nom: string; quantite: number; montant: number }>();
  let vendue = 0, ca = 0, commission = 0, part = 0;
  for (const v of ventes) {
    vendue += v.quantite;
    ca += Math.round(v.total * 100);
    commission += Math.round(v.commission * 100);
    part += Math.round(v.part * 100);
    const l = parLivre.get(v.livreId) ?? { nom: noms.get(v.livreId) ?? v.nom, quantite: 0, montant: 0 };
    l.quantite += v.quantite;
    l.montant += v.total;
    parLivre.set(v.livreId, l);
  }
  return {
    livresDifferents: livres.length,
    quantiteDeposee: depots.data.reduce((s, d) => s + d.quantite, 0),
    quantiteVendueTotale: vendue + vendues.data.reduce((s, r) => s + (r.quantite_vendue ?? 0), 0),
    quantiteVendue: vendue,
    quantiteRestante: livres.reduce((s, l) => s + l.stock, 0),
    chiffreAffaires: ca / 100,
    commission: commission / 100,
    montantBibliotheque: part / 100,
    periode: { debut: periode.debut, premier: periode.premier, derniereLigne: ventes.length ? ventes[ventes.length - 1].id : null },
    plusVendus: [...parLivre.values()]
      .map((l) => ({ ...l, montant: arrondir(l.montant) }))
      .sort((a, b) => b.quantite - a.quantite || b.montant - a.montant || a.nom.localeCompare(b.nom)),
  };
}
