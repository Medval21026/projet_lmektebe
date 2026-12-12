"use server";

import { exigerUtilisateur } from "@/lib/supabase/auth";

import { revalidatePath } from "next/cache";
import { enregistrerRapport, preparerEnvoiRapport, preparerRapport, supprimerRapport } from "@/lib/livres/rapports";
import type { ResultatEnregistrement, ResultatEnvoi, ResultatPreparation, ResultatSuppression } from "@/lib/livres/rapports-types";

/*
 * Server Actions de la section Rapports (Ma librairie). Lecture seule des
 * ventes ; seul le rapport (PDF + totaux) est enregistré ou supprimé.
 */

/** Chiffres de la période choisie, pour dessiner le PDF dans le navigateur. */
export async function preparerRapportVentes(debut: string, fin: string): Promise<ResultatPreparation> {
  await exigerUtilisateur();
  return preparerRapport(debut, fin);
}

/** Adresse signée où le navigateur envoie le PDF (`remplacer` : régénération confirmée). */
export async function preparerEnvoiRapportVentes(debut: string, fin: string, remplacer: boolean): Promise<ResultatEnvoi> {
  await exigerUtilisateur();
  return preparerEnvoiRapport(debut, fin, remplacer === true);
}

/** PDF envoyé : vérifié puis enregistré dans la section Rapports. */
export async function enregistrerRapportVentes(debut: string, fin: string, remplacer: boolean): Promise<ResultatEnregistrement> {
  await exigerUtilisateur();
  const resultat = await enregistrerRapport(debut, fin, remplacer === true);
  if (resultat.statut === "succes") revalidatePath("/rapports");
  return resultat;
}

/** Croix (x) : supprime le rapport (ligne + PDF) ; les ventes ne changent pas. */
export async function supprimerRapportVentes(id: number): Promise<ResultatSuppression> {
  await exigerUtilisateur();
  const resultat = await supprimerRapport(id);
  if (resultat.statut === "succes") revalidatePath("/rapports");
  return resultat;
}
