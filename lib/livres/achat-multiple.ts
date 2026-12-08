import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import {
  lirePrix,
  lireQuantite,
  totalGeneral,
  verifierSaisie,
  type ResultatAchatMultiple,
  type SaisieAchatMultiple,
} from "./achat-multiple-types";

/*
 * Enregistrement de plusieurs livres en une opération (Ma librairie).
 * Pas de second système : la fonction SQL enregistrer_achat_multiple_librairie
 * (migration 20261218090000) crée un nouveau livre par ligne dans « Les livres
 * de commerce » (même si le nom existe déjà : choix de l'utilisateur), puis
 * appelle l'achat existant (enregistrer_achat_librairie) : achat, lignes,
 * mouvements d'entrée et stock, en UNE transaction. Si une ligne échoue, rien
 * n'est enregistré.
 */
export async function enregistrerAchatMultiple(saisie: SaisieAchatMultiple): Promise<ResultatAchatMultiple> {
  const lignes = Array.isArray(saisie?.lignes) ? saisie.lignes : [];
  const verification = verifierSaisie(lignes);
  if (verification.general) return { statut: "erreur", erreur: verification.general };
  if (verification.lignes.length) return { statut: "erreur", erreur: verification.lignes[0].erreur, lignes: verification.lignes };

  const pLignes = lignes.map((l) => ({
    nom: String(l.nom).replace(/\s+/g, " ").trim(),
    quantite: lireQuantite(l.quantite),
    prix_achat_unitaire: lirePrix(l.prix),
    ...(l.type ? { type: l.type } : {}),
  }));

  const { data, error } = await supabaseServer().rpc("enregistrer_achat_multiple_librairie", { p_lignes: pLignes });
  if (error) {
    console.error("enregistrerAchatMultiple :", error);
    return { statut: "erreur", erreur: "generic" };
  }
  const r = Array.isArray(data) ? data[0] : data;
  if (!r) return { statut: "erreur", erreur: "generic" };
  return {
    statut: "succes",
    achatId: r.achat_id,
    livres: pLignes.length,
    livresCrees: r.livres_crees,
    exemplaires: pLignes.reduce((s, l) => s + l.quantite, 0),
    total: totalGeneral(lignes),
  };
}
