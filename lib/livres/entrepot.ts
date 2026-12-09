import "server-only";
import { supabaseServer, urlPubliqueImage } from "@/lib/supabase/server";
import { jourLocal } from "./reglements-types";
import {
  bornesUtc,
  TAILLE_PAGE_ENTREPOT,
  totalLignes,
  type LigneVenteEntrepot,
  type MouvementEntrepot,
  type Periode,
  type SensMouvement,
  type VenteEntrepot,
} from "./entrepot-types";
import { QUANTITE_MAX, type Livre, type ResultatVente } from "./types";

/*
 * Requêtes de l'espace « Entrepôt ».
 * Elles n'interrogent QUE les tables *_entrepot et les mouvements dont
 * systeme = 'entrepot' : aucune donnée de Ma librairie ou des bibliothèques
 * partenaires ne peut s'y mélanger, et aucune écriture n'y touche.
 */

const TAILLE_LECTURE = 1000;

/** Livres de l'entrepôt avec leur stock (du plus récent au plus ancien). */
export async function listerLivresEntrepot(): Promise<Livre[]> {
  const { data, error } = await supabaseServer()
    .from("livres_entrepot")
    .select("id, nom, type, edition, prix_vente, image_url, stock:stocks_entrepot(quantite)")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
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

/** Toutes les lignes de vente de l'entrepôt (lecture par pages : rien n'est perdu au-delà de 1000). */
export async function lignesVentesEntrepot(): Promise<LigneVenteEntrepot[]> {
  const db = supabaseServer();
  const lignes: LigneVenteEntrepot[] = [];
  for (let debut = 0; ; debut += TAILLE_LECTURE) {
    const { data, error } = await db
      .from("details_ventes_entrepot")
      .select("vente_id, livre_id, quantite, prix_unitaire, vente:ventes_entrepot(date_vente), livre:livres_entrepot(nom, type)")
      .order("id")
      .range(debut, debut + TAILLE_LECTURE - 1);
    if (error) throw error;
    for (const l of data) {
      if (!l.vente || !l.livre) continue;
      lignes.push({
        venteId: l.vente_id, jour: jourLocal(l.vente.date_vente), livreId: l.livre_id, nom: l.livre.nom, type: l.livre.type,
        quantite: l.quantite, prixUnitaire: Number(l.prix_unitaire),
      });
    }
    if (data.length < TAILLE_LECTURE) break;
  }
  return lignes;
}

/** Historique des ventes (plus récentes d'abord), une page, avec le détail de chaque vente. */
export async function listerVentesEntrepot(periode: Pick<Periode, "du" | "au">, page: number): Promise<{ ventes: VenteEntrepot[]; total: number }> {
  const { debut, finExclue } = bornesUtc(periode);
  let requete = supabaseServer()
    .from("ventes_entrepot")
    .select("id, date_vente, details:details_ventes_entrepot(livre_id, quantite, prix_unitaire, livre:livres_entrepot(nom, type))", { count: "exact" })
    .order("date_vente", { ascending: false })
    .order("id", { ascending: false });
  if (debut) requete = requete.gte("date_vente", debut);
  if (finExclue) requete = requete.lt("date_vente", finExclue);
  const de = (page - 1) * TAILLE_PAGE_ENTREPOT;
  const { data, error, count } = await requete.range(de, de + TAILLE_PAGE_ENTREPOT - 1);
  // PGRST103 : page au-delà de la dernière -> page vide
  if (error && error.code !== "PGRST103") throw error;
  const ventes = (data ?? []).map((v) => {
    const lignes = (v.details ?? []).map((d) => {
      const prixUnitaire = Number(d.prix_unitaire);
      return { livreId: d.livre_id, nom: d.livre?.nom ?? "", type: d.livre?.type ?? "moyen", quantite: d.quantite, prixUnitaire, total: totalLignes([{ quantite: d.quantite, prixUnitaire }]) };
    }).sort((a, b) => a.nom.localeCompare(b.nom));
    return { id: v.id, date: v.date_vente, lignes, quantite: lignes.reduce((s, l) => s + l.quantite, 0), total: totalLignes(lignes) };
  });
  return { ventes, total: count ?? 0 };
}

/** Historique des mouvements de stock de l'entrepôt (plus récents d'abord), une page. */
export async function listerMouvementsEntrepot(
  filtre: Pick<Periode, "du" | "au"> & { sens: SensMouvement | null; livreId: number | null },
  page: number,
): Promise<{ mouvements: MouvementEntrepot[]; total: number }> {
  const { debut, finExclue } = bornesUtc(filtre);
  let requete = supabaseServer()
    .from("mouvements_stock")
    .select("id, date_mouvement, type_mouvement, quantite, livre_id, livre:livres_entrepot(nom)", { count: "exact" })
    .eq("systeme", "entrepot")
    .order("date_mouvement", { ascending: false })
    .order("id", { ascending: false });
  if (debut) requete = requete.gte("date_mouvement", debut);
  if (finExclue) requete = requete.lt("date_mouvement", finExclue);
  // Entrées : ajustements positifs (et entrées d'achat, s'il y en avait) ; ventes : sorties ; corrections : ajustements négatifs
  if (filtre.sens === "entrees") requete = requete.or("type_mouvement.eq.entree,and(type_mouvement.eq.ajustement,quantite.gt.0)");
  if (filtre.sens === "ventes") requete = requete.eq("type_mouvement", "sortie");
  if (filtre.sens === "corrections") requete = requete.eq("type_mouvement", "ajustement").lt("quantite", 0);
  if (filtre.livreId) requete = requete.eq("livre_entrepot_id", filtre.livreId);
  const de = (page - 1) * TAILLE_PAGE_ENTREPOT;
  const { data, error, count } = await requete.range(de, de + TAILLE_PAGE_ENTREPOT - 1);
  if (error && error.code !== "PGRST103") throw error;
  return {
    mouvements: (data ?? []).map((m) => ({ id: m.id, date: m.date_mouvement, type: m.type_mouvement, quantite: m.quantite, livreId: m.livre_id, nom: m.livre?.nom ?? "" })),
    total: count ?? 0,
  };
}

/**
 * Vente d'UN livre de l'entrepôt (bouton « Vendre ») au prix saisi (figé sur la ligne,
 * la fiche du livre n'est pas modifiée). RPC transactionnelle enregistrer_vente_entrepot :
 * en-tête, ligne et mouvement de sortie ; stock insuffisant -> rien n'est enregistré.
 */
export async function enregistrerVenteEntrepot(id: number, quantiteBrute: string, prixBrut: string): Promise<ResultatVente> {
  const texteQuantite = String(quantiteBrute ?? "").trim();
  const quantite = Number(texteQuantite);
  if (!/^\d+$/.test(texteQuantite) || quantite < 1 || quantite > QUANTITE_MAX) return { statut: "erreur", erreur: "saleQuantityInvalid" };

  const textePrix = String(prixBrut ?? "").replace(",", ".").trim();
  const prix = Number(textePrix);
  if (!/^\d+(\.\d{1,2})?$/.test(textePrix) || !Number.isFinite(prix) || prix > 9_999_999_999) return { statut: "erreur", erreur: "salePriceInvalid" };

  const db = supabaseServer();
  const { data: livre, error: lecture } = await db
    .from("livres_entrepot")
    .select("nom, stock:stocks_entrepot(quantite)")
    .eq("id", id)
    .maybeSingle();
  if (lecture) { console.error("enregistrerVenteEntrepot :", lecture); return { statut: "erreur", erreur: "generic" }; }
  if (!livre) return { statut: "erreur", erreur: "notFound" };

  const stock = livre.stock?.quantite ?? 0;
  if (quantite > stock) return { statut: "erreur", erreur: "stockInsufficient", stockActuel: stock };

  const { error } = await db.rpc("enregistrer_vente_entrepot", {
    p_lignes: [{ livre_id: id, quantite, prix_unitaire: prix }],
  });
  if (error) {
    // 23514 : stock devenu insuffisant entre la lecture et la vente -> rien n'est enregistré
    if (error.code === "23514") {
      const { data } = await db.from("stocks_entrepot").select("quantite").eq("livre_id", id).maybeSingle();
      return { statut: "erreur", erreur: "stockInsufficient", stockActuel: data?.quantite };
    }
    console.error("enregistrerVenteEntrepot :", error);
    return { statut: "erreur", erreur: "generic" };
  }

  return { statut: "succes", nom: livre.nom, quantite, prixUnitaire: prix, total: Math.round(prix * quantite * 100) / 100, stockRestant: stock - quantite };
}
