import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { QUANTITE_MAX, type ResultatVente } from "./types";

/*
 * Enregistrement d'une vente de « Ma librairie » : UNE seule implémentation,
 * utilisée par le bouton « Vendre » et par la vente à un client (achats pour
 * clients). Elle passe par le RPC enregistrer_vente_librairie (vente + ligne +
 * mouvement de sortie dans une transaction). L'appelant rafraîchit ses pages.
 */

export async function enregistrerVenteLibrairie(id: number, quantiteBrute: string, prixBrut: string): Promise<ResultatVente> {
  const texteQuantite = String(quantiteBrute ?? "").trim();
  const quantite = Number(texteQuantite);
  if (!/^\d+$/.test(texteQuantite) || quantite < 1 || quantite > QUANTITE_MAX) return { statut: "erreur", erreur: "saleQuantityInvalid" };

  const textePrix = String(prixBrut ?? "").replace(",", ".").trim();
  const prix = Number(textePrix);
  if (!/^\d+(\.\d{1,2})?$/.test(textePrix) || !Number.isFinite(prix) || prix > 9_999_999_999) return { statut: "erreur", erreur: "salePriceInvalid" };

  const db = supabaseServer();
  const { data: livre, error: lecture } = await db
    .from("livres_librairie")
    .select("nom, stock:stocks_librairie(quantite)")
    .eq("id", id)
    .maybeSingle();
  if (lecture) { console.error("enregistrerVenteLibrairie :", lecture); return { statut: "erreur", erreur: "generic" }; }
  if (!livre) return { statut: "erreur", erreur: "notFound" };

  const stock = livre.stock?.quantite ?? 0;
  if (quantite > stock) return { statut: "erreur", erreur: "stockInsufficient", stockActuel: stock };

  const { error } = await db.rpc("enregistrer_vente_librairie", {
    p_lignes: [{ livre_id: id, quantite, prix_unitaire: prix }],
  });
  if (error) {
    // 23514 : stock devenu insuffisant entre la lecture et la vente -> rien n'est enregistré
    if (error.code === "23514") {
      const { data } = await db.from("stocks_librairie").select("quantite").eq("livre_id", id).maybeSingle();
      return { statut: "erreur", erreur: "stockInsufficient", stockActuel: data?.quantite };
    }
    console.error("enregistrerVenteLibrairie :", error);
    return { statut: "erreur", erreur: "generic" };
  }

  return { statut: "succes", nom: livre.nom, quantite, prixUnitaire: prix, total: Math.round(prix * quantite * 100) / 100, stockRestant: stock - quantite };
}
