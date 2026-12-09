"use server";

import { revalidatePath } from "next/cache";
import { schemaManquant } from "@/lib/supabase/erreurs";
import { supabaseServer } from "@/lib/supabase/server";
import { lireCommission } from "@/lib/livres/autres-types";
import { lirePrix } from "@/lib/livres/vente-groupe-types";
import { listerTransferts, transfererLivres } from "@/lib/livres/associees";
import {
  NOM_ASSOCIEE_MAX,
  TELEPHONE_ASSOCIEE_MAX,
  lireDate,
  type ChampAssociee,
  type CleErreurAssociee,
  type EtatAssociee,
  type LigneTransfert,
  type ResultatPrix,
  type ResultatTransfert,
  type SaisieLigneTransfert,
} from "@/lib/livres/associees-types";

/*
 * Server Actions des « Bibliothèques associées » (tables *_associe(e)s).
 * Fiche (nom, téléphone, commission %, date de création), transfert depuis
 * l'Entrepôt (tout ou rien, en base), prix propre à chaque bibliothèque.
 * Aucune vente, aucun règlement, aucun calcul de commission.
 */

const rafraichir = (bibliothequeId?: number) => {
  revalidatePath("/bibliotheques-associees");
  revalidatePath("/bibliotheques-associees/transferts");
  if (bibliothequeId) revalidatePath(`/bibliotheques-associees/${bibliothequeId}`);
};

const erreurFiche = (erreur?: CleErreurAssociee, champs?: Partial<Record<ChampAssociee, CleErreurAssociee>>): EtatAssociee =>
  ({ statut: "erreur", erreur, champs, jeton: Date.now() });

function lireFiche(form: FormData) {
  const champs: Partial<Record<ChampAssociee, CleErreurAssociee>> = {};
  const nom = String(form.get("nom") ?? "").replace(/\s+/g, " ").trim();
  const telephone = String(form.get("telephone") ?? "").replace(/\s+/g, " ").trim();
  const commission = lireCommission(String(form.get("commission") ?? ""));
  const dateCreation = lireDate(String(form.get("dateCreation") ?? ""));
  if (!nom) champs.nom = "nameRequired";
  else if (nom.length > NOM_ASSOCIEE_MAX) champs.nom = "nameTooLong";
  if (telephone && (!/^[+\d\s().-]+$/.test(telephone) || !/\d/.test(telephone) || telephone.length > TELEPHONE_ASSOCIEE_MAX)) champs.telephone = "phoneInvalid";
  if (!Number.isFinite(commission)) champs.commission = "commissionInvalid";
  if (!dateCreation) champs.dateCreation = "dateInvalid";
  return Object.keys(champs).length || !dateCreation
    ? { champs }
    : { donnees: { nom, telephone: telephone || null, pourcentage_commission: commission, date_creation: dateCreation } };
}

const echec = (contexte: string, e: unknown): EtatAssociee => {
  console.error(contexte, e);
  return erreurFiche(e && typeof e === "object" && schemaManquant(e as { code?: string }) ? "databaseOutdated" : "generic");
};

export async function creerBibliothequeAssociee(_etat: EtatAssociee, form: FormData): Promise<EtatAssociee> {
  const { donnees, champs } = lireFiche(form);
  if (!donnees) return erreurFiche(undefined, champs);
  const { data, error } = await supabaseServer().from("bibliotheques_associees").insert(donnees).select("id").single();
  if (error) return echec("creerBibliothequeAssociee :", error);
  rafraichir();
  return { statut: "succes", nom: donnees.nom, id: data.id, jeton: Date.now() };
}

/** Modification de la fiche : nom, téléphone, commission (information seulement), date de création. */
export async function modifierBibliothequeAssociee(id: number, _etat: EtatAssociee, form: FormData): Promise<EtatAssociee> {
  if (!Number.isSafeInteger(id) || id < 1) return erreurFiche("notFound");
  const { donnees, champs } = lireFiche(form);
  if (!donnees) return erreurFiche(undefined, champs);
  const { data, error } = await supabaseServer().from("bibliotheques_associees").update(donnees).eq("id", id).select("id");
  if (error) return echec("modifierBibliothequeAssociee :", error);
  if (!data?.length) return erreurFiche("notFound");
  rafraichir(id);
  return { statut: "succes", nom: donnees.nom, id, jeton: Date.now() };
}

/** Transfert depuis l'Entrepôt (plusieurs livres, une transaction). */
export async function transfererVersBibliotheque(bibliothequeId: number, lignes: SaisieLigneTransfert[]): Promise<ResultatTransfert> {
  const r = await transfererLivres(bibliothequeId, lignes);
  if (r.statut === "succes") {
    rafraichir(bibliothequeId);
    // Le stock de l'Entrepôt a baissé : ses pages se mettent à jour
    revalidatePath("/entrepot");
    revalidatePath("/entrepot/livres");
  }
  return r;
}

/** Prix d'un livre dans CETTE bibliothèque uniquement (l'Entrepôt et les autres bibliothèques ne changent pas). */
export async function modifierPrixLivreAssocie(bibliothequeId: number, livreId: number, prixSaisi: string): Promise<ResultatPrix> {
  if (!Number.isSafeInteger(bibliothequeId) || bibliothequeId < 1 || !Number.isSafeInteger(livreId) || livreId < 1) return { statut: "erreur", erreur: "notFound" };
  const prix = lirePrix(prixSaisi);
  if (!(prix <= 9_999_999_999)) return { statut: "erreur", erreur: "priceInvalid" };
  const { data, error } = await supabaseServer().from("livres_associes")
    .update({ prix_vente: prix })
    .eq("id", livreId).eq("bibliotheque_id", bibliothequeId)
    .select("id, livre:livres_entrepot(nom)");
  if (error) { console.error("modifierPrixLivreAssocie :", error); return { statut: "erreur", erreur: "generic" }; }
  if (!data?.length) return { statut: "erreur", erreur: "notFound" };
  rafraichir(bibliothequeId);
  return { statut: "succes", nom: data[0].livre?.nom ?? "", prix };
}

/** Mouvements (transferts reçus) d'un livre du catalogue de CETTE bibliothèque. */
export async function mouvementsLivreAssocie(bibliothequeId: number, livreId: number): Promise<LigneTransfert[] | null> {
  if (!Number.isSafeInteger(bibliothequeId) || bibliothequeId < 1 || !Number.isSafeInteger(livreId) || livreId < 1) return null;
  try {
    return (await listerTransferts({ bibliothequeId, livreAssocieId: livreId, tout: true })).lignes;
  } catch (e) {
    console.error("mouvementsLivreAssocie :", e);
    return null;
  }
}
