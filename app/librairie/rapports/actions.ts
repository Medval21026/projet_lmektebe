"use server";

import { revalidatePath } from "next/cache";
import { enregistrerRapport, preparerRapport } from "@/lib/livres/rapports";
import type { ResultatEnregistrement, ResultatPreparation } from "@/lib/livres/rapports-types";

/*
 * Server Actions de la section Rapports (Ma librairie). Lecture seule des
 * ventes ; seul le rapport (PDF + totaux) est enregistré.
 */

/** Chiffres de la période choisie, pour dessiner le PDF dans le navigateur. */
export async function preparerRapportVentes(debut: string, fin: string): Promise<ResultatPreparation> {
  return preparerRapport(debut, fin);
}

/** PDF généré dans le navigateur ; `remplacer` : régénération confirmée d'une période existante. */
export async function enregistrerRapportVentes(debut: string, fin: string, form: FormData, remplacer: boolean): Promise<ResultatEnregistrement> {
  const resultat = await enregistrerRapport(debut, fin, form.get("pdf"), remplacer === true);
  if (resultat.statut === "succes") revalidatePath("/librairie/rapports");
  return resultat;
}
