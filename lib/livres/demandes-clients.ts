import "server-only";
import { supabaseServer, urlPubliqueImage } from "@/lib/supabase/server";
import { estStatutDemande, normaliserNomLivre, type DemandeClient } from "./demandes-types";
import { estPropriete, type Livre } from "./types";

/*
 * Lecture des achats pour clients de « Ma librairie » : la vue
 * suivi_demandes_clients_librairie fournit l'état et les quantités vendues
 * (calculés depuis les ventes réelles) ; le livre réservé est lu avec son stock
 * pour la vente au client. Les livres de « Les livres de commerce » servent à
 * annoncer où iront les exemplaires (livre du même nom, sinon nouveau livre).
 */

export async function listerDemandesClients(): Promise<DemandeClient[]> {
  const db = supabaseServer();
  const { data, error } = await db.from("suivi_demandes_clients_librairie").select("*").order("date_demande", { ascending: false }).order("id", { ascending: false });
  if (error) throw error;

  const ids = data.map((d) => d.livre_id).filter((id): id is number => id !== null);
  const livres = new Map<number, Livre>();

  // Livres de commerce par nom normalisé (le plus ancien, comme public.livre_commerce_existant_librairie)
  const { data: commerce, error: erreurCommerce } = await db
    .from("livres_librairie")
    .select("id, nom, type, stock:stocks_librairie(quantite)")
    .eq("propriete", "achete")
    .eq("reserve_client", false)
    .order("id");
  if (erreurCommerce) throw erreurCommerce;
  const parNom = new Map<string, { id: number; nom: string; stock: number; type: Livre["type"] }>();
  for (const l of commerce) {
    const cle = normaliserNomLivre(l.nom);
    if (!parNom.has(cle)) parNom.set(cle, { id: l.id, nom: l.nom, stock: l.stock?.quantite ?? 0, type: l.type });
  }

  if (ids.length) {
    const { data: lus, error: erreurLivres } = await db
      .from("livres_librairie")
      .select("id, nom, type, edition, propriete, prix_vente, image_url, stock:stocks_librairie(quantite)")
      .in("id", ids);
    if (erreurLivres) throw erreurLivres;
    for (const l of lus) {
      livres.set(l.id, {
        id: l.id,
        nom: l.nom,
        type: l.type,
        edition: l.edition,
        propriete: estPropriete(l.propriete) ? l.propriete : null,
        prixVente: Number(l.prix_vente),
        imageUrl: urlPubliqueImage(l.image_url),
        stock: l.stock?.quantite ?? 0,
      });
    }
  }

  return data.flatMap((d) => {
    if (d.id === null || d.nom_livre === null || d.quantite_demandee === null || d.date_demande === null || !estStatutDemande(d.statut)) return [];
    const achat = d.achat_id !== null && d.date_achat !== null
      ? {
          prixAchat: Number(d.prix_achat_unitaire),
          quantiteAchetee: d.quantite_achetee ?? 0,
          quantiteReservee: d.quantite_reservee ?? 0,
          quantiteSupplementaire: d.quantite_supplementaire ?? 0,
          supplementAjoute: d.supplement_ajoute ?? false,
          vendeur: d.vendeur,
          dateAchat: d.date_achat,
        }
      : null;
    return [{
      id: d.id,
      telephone: d.telephone_client,
      nomLivre: d.nom_livre,
      quantiteDemandee: d.quantite_demandee,
      prixConvenu: d.prix_convenu === null ? null : Number(d.prix_convenu),
      dateDemande: d.date_demande,
      dateAnnulation: d.date_annulation,
      statut: d.statut,
      achat,
      quantiteVendue: Number(d.quantite_vendue ?? 0),
      montantVendu: Number(d.montant_vendu ?? 0),
      derniereVente: d.derniere_vente,
      livre: d.livre_id !== null ? livres.get(d.livre_id) ?? null : null,
      dateCloture: d.date_cloture,
      liberation: d.livre_libere_id !== null && d.quantite_liberee !== null ? { quantite: d.quantite_liberee, livreId: d.livre_libere_id } : null,
      // Le livre réservé lui-même n'est jamais sa propre destination
      livreCommerce: ((c) => (c && c.id !== d.livre_id ? c : null))(parNom.get(normaliserNomLivre(d.nom_livre))),
    }];
  });
}
