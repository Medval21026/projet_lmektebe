"use server";

import { exigerUtilisateur } from "@/lib/supabase/auth";

import { revalidatePath } from "next/cache";
import { attacherPdfVenteGroupe, enregistrerVenteGroupe, retirerPdfVenteGroupe } from "@/lib/livres/vente-groupe";
import type { ResultatPdf, ResultatRetrait, ResultatVenteGroupe, SaisieVenteGroupe } from "@/lib/livres/vente-groupe-types";

/*
 * Server Actions de la vente par groupe (Ma librairie).
 * La vente est une vente de Ma librairie : statistiques et livres sont rafraîchis.
 */

export async function vendreParGroupe(saisie: SaisieVenteGroupe): Promise<ResultatVenteGroupe> {
  await exigerUtilisateur();
  const resultat = await enregistrerVenteGroupe(saisie);
  if (resultat.statut === "succes") {
    revalidatePath("/librairie");
    revalidatePath("/librairie/livres");
  }
  return resultat;
}

/** PDF généré dans le navigateur après la vente, enregistré une seule fois. */
export async function enregistrerPdfVenteGroupe(id: number, form: FormData): Promise<ResultatPdf> {
  await exigerUtilisateur();
  const resultat = await attacherPdfVenteGroupe(id, form.get("pdf"));
  if (resultat.statut === "succes") revalidatePath("/librairie/paiements");
  return resultat;
}

/** Croix (x) de l'historique : le document est retiré (fichier effacé) ; la vente reste comptée. */
export async function retirerDocumentVenteGroupe(id: number): Promise<ResultatRetrait> {
  await exigerUtilisateur();
  const resultat = await retirerPdfVenteGroupe(id);
  if (resultat.statut === "succes") revalidatePath("/librairie/paiements");
  return resultat;
}
