import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { bornesJour, calculerTableauJour, type AchatJour, type DemandeLivreReserve, type TableauJour, type VenteJour } from "./activite-jour-types";

/**
 * Activité du jour de « Ma librairie » (journée locale de Nouakchott), en lecture
 * seule et uniquement dans les tables *_librairie : ventes (avec les ventes par
 * groupe et les ventes aux clients), achats. Ni Entrepôt ni bibliothèques des
 * autres, et aucune table statistique : tout est recalculé à chaque affichage.
 */
export async function chargerTableauJour(maintenant: Date = new Date()): Promise<TableauJour> {
  const { debut, fin } = bornesJour(maintenant);
  const db = supabaseServer();

  const [ventesLues, achatsLus] = await Promise.all([
    db.from("ventes_librairie")
      .select("id, date_vente, lignes:details_ventes_librairie(livre_id, quantite, prix_unitaire, livre:livres_librairie(nom)), groupe:ventes_groupe_librairie(id)")
      .gte("date_vente", debut.toISOString())
      .lt("date_vente", fin.toISOString()),
    db.from("achats_librairie")
      .select("id, date_achat, lignes:details_achats_librairie(quantite, prix_achat_unitaire)")
      .gte("date_achat", debut.toISOString())
      .lt("date_achat", fin.toISOString()),
  ]);
  if (ventesLues.error) throw ventesLues.error;
  if (achatsLus.error) throw achatsLus.error;

  const ventes: VenteJour[] = ventesLues.data.map((v) => ({
    id: v.id,
    date: v.date_vente,
    lignes: v.lignes.map((l) => ({ livreId: l.livre_id, nom: l.livre?.nom ?? "", quantite: l.quantite, prixUnitaire: Number(l.prix_unitaire) })),
    groupe: v.groupe !== null,
  }));
  const achats: AchatJour[] = achatsLus.data.map((a) => ({
    id: a.id,
    date: a.date_achat,
    lignes: a.lignes.map((l) => ({ quantite: l.quantite, prixAchat: Number(l.prix_achat_unitaire) })),
  }));

  // Ventes aux clients : livres vendus aujourd'hui qui sont le livre réservé d'une demande
  const livresVendus = [...new Set(ventes.flatMap((v) => v.lignes.map((l) => l.livreId)))];
  let demandes: DemandeLivreReserve[] = [];
  if (livresVendus.length > 0) {
    const { data, error } = await db.from("demandes_clients_librairie")
      .select("livre_id, date_annulation, date_cloture")
      .in("livre_id", livresVendus);
    if (error) throw error;
    demandes = data
      .filter((d): d is typeof d & { livre_id: number } => d.livre_id !== null)
      .map((d) => ({ livreId: d.livre_id, finSuivi: d.date_annulation ?? d.date_cloture }));
  }

  return calculerTableauJour({ ventes, achats, demandes });
}
