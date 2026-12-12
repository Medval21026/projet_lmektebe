import "server-only";
import { cache } from "react";
import { schemaManquant } from "@/lib/supabase/erreurs";
import { supabaseServer } from "@/lib/supabase/server";
import { SEUILS_DEFAUT, type EspaceSeuils, type ResultatSeuils, type SeuilsStock } from "./seuils-types";

/*
 * Seuils de stock PROPRES à chaque espace (aucune configuration commune) :
 *   seuils_stock_espaces              : Entrepôt ('entrepot') et Ma librairie ('librairie') ;
 *   seuils_stock_bibliotheques_autres : une ligne par Bibliothèque partenaire (absente : 0 / 9).
 * Tant que la migration n'est pas appliquée, les valeurs initiales sont utilisées
 * et la modification est refusée (modifiable = false).
 */

export type ConfigurationSeuils = { seuils: SeuilsStock; modifiable: boolean };

/** Seuils de l'Entrepôt ou de Ma librairie (une lecture par requête et par espace). */
export const lireSeuilsEspace = cache(async (espace: EspaceSeuils): Promise<ConfigurationSeuils> => {
  const { data, error } = await supabaseServer().from("seuils_stock_espaces").select("seuil_rupture, seuil_faible").eq("espace", espace).maybeSingle();
  if (error) {
    if (schemaManquant(error)) return { seuils: SEUILS_DEFAUT[espace], modifiable: false };
    throw error;
  }
  return { seuils: data ? { rupture: data.seuil_rupture, faible: data.seuil_faible } : SEUILS_DEFAUT[espace], modifiable: true };
});

/** Seuils d'UNE bibliothèque partenaire (sans ligne : valeurs initiales 0 / 9). */
export const lireSeuilsBibliotheque = cache(async (bibliothequeId: number): Promise<ConfigurationSeuils> => {
  const { data, error } = await supabaseServer().from("seuils_stock_bibliotheques_autres").select("seuil_rupture, seuil_faible").eq("bibliotheque_id", bibliothequeId).maybeSingle();
  if (error) {
    if (schemaManquant(error)) return { seuils: SEUILS_DEFAUT.partenaire, modifiable: false };
    throw error;
  }
  return { seuils: data ? { rupture: data.seuil_rupture, faible: data.seuil_faible } : SEUILS_DEFAUT.partenaire, modifiable: true };
});

function resultat(error: { code?: string | null } | null, seuils: SeuilsStock, origine: string): ResultatSeuils {
  if (!error) return { statut: "succes", seuils };
  if (schemaManquant(error)) { console.error(`${origine} : base non à jour :`, error); return { statut: "erreur", erreur: "databaseOutdated" }; }
  if (error.code === "23514") return { statut: "erreur", erreur: "order" };
  if (error.code === "23503") return { statut: "erreur", erreur: "notFound" };
  console.error(`${origine} :`, error);
  return { statut: "erreur", erreur: "generic" };
}

/** Enregistre les seuils (déjà validés) de l'Entrepôt ou de Ma librairie UNIQUEMENT. */
export async function enregistrerSeuilsEspace(espace: EspaceSeuils, seuils: SeuilsStock): Promise<ResultatSeuils> {
  const { error } = await supabaseServer().from("seuils_stock_espaces")
    .upsert({ espace, seuil_rupture: seuils.rupture, seuil_faible: seuils.faible, date_modification: new Date().toISOString() });
  return resultat(error, seuils, `enregistrerSeuilsEspace(${espace})`);
}

/** Enregistre les seuils d'UNE bibliothèque partenaire ; les autres bibliothèques ne changent pas. */
export async function enregistrerSeuilsBibliotheque(bibliothequeId: number, seuils: SeuilsStock): Promise<ResultatSeuils> {
  const { error } = await supabaseServer().from("seuils_stock_bibliotheques_autres")
    .upsert({ bibliotheque_id: bibliothequeId, seuil_rupture: seuils.rupture, seuil_faible: seuils.faible, date_modification: new Date().toISOString() });
  return resultat(error, seuils, `enregistrerSeuilsBibliotheque(${bibliothequeId})`);
}
