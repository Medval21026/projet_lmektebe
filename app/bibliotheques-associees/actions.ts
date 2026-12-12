"use server";

import { exigerUtilisateur } from "@/lib/supabase/auth";

import { revalidatePath } from "next/cache";
import { schemaManquant } from "@/lib/supabase/erreurs";
import { supabaseServer } from "@/lib/supabase/server";
import { lireCommission } from "@/lib/livres/autres-types";
import { lirePrix } from "@/lib/livres/vente-groupe-types";
import { ajusterStockAssocie, dernierMouvementLivreAssocie, listerMouvementsLivre, reglerBibliotheque, transfererLivres } from "@/lib/livres/associees";
import type { ResultatQuantite } from "@/lib/livres/types";
import {
  NOM_ASSOCIEE_MAX,
  TELEPHONE_ASSOCIEE_MAX,
  lireDate,
  type ChampAssociee,
  type CleErreurAssociee,
  type EtatAssociee,
  type MouvementLivreAssocie,
  type ResultatPrix,
  type ResultatReglementAssocie,
  type SaisieLigneReglement,
  type ResultatTransfert,
  type SaisieLigneTransfert,
} from "@/lib/livres/associees-types";

/*
 * Server Actions des « Bibliothèques associées » (tables *_associe(e)s).
 * Fiche (nom, téléphone, commission %, date de création), transfert depuis
 * l'Entrepôt (tout ou rien, en base), prix propre à chaque bibliothèque,
 * règlement des livres vendus (tout ou rien, en base ; stock de CETTE
 * bibliothèque seulement), ajustement − / + de la quantité d'un livre.
 */

const rafraichir = (bibliothequeId?: number) => {
  revalidatePath("/bibliotheques-associees");
  if (bibliothequeId) {
    revalidatePath(`/bibliotheques-associees/${bibliothequeId}`);
    revalidatePath(`/bibliotheques-associees/${bibliothequeId}/transferts`);
  }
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
  await exigerUtilisateur();
  const { donnees, champs } = lireFiche(form);
  if (!donnees) return erreurFiche(undefined, champs);
  const { data, error } = await supabaseServer().from("bibliotheques_associees").insert(donnees).select("id").single();
  if (error) return echec("creerBibliothequeAssociee :", error);
  rafraichir();
  return { statut: "succes", nom: donnees.nom, id: data.id, jeton: Date.now() };
}

/** Modification de la fiche : nom, téléphone, commission (part de la bibliothèque aux prochains règlements), date de création. */
export async function modifierBibliothequeAssociee(id: number, _etat: EtatAssociee, form: FormData): Promise<EtatAssociee> {
  await exigerUtilisateur();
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
  await exigerUtilisateur();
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
  await exigerUtilisateur();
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

/** « Faire le règlement » : quantités vendues, commission de la fiche ; stock de CETTE bibliothèque diminué. */
export async function faireReglementAssocie(bibliothequeId: number, lignes: SaisieLigneReglement[], commission: number): Promise<ResultatReglementAssocie> {
  await exigerUtilisateur();
  const r = await reglerBibliotheque(bibliothequeId, lignes, commission);
  if (r.statut === "succes") rafraichir(bibliothequeId);
  return r;
}

/** Mouvements d'un livre du catalogue de CETTE bibliothèque : transferts reçus (entrées) et ventes réglées (sorties). */
export async function mouvementsLivreAssocie(bibliothequeId: number, livreId: number): Promise<MouvementLivreAssocie[] | null> {
  await exigerUtilisateur();
  if (!Number.isSafeInteger(bibliothequeId) || bibliothequeId < 1 || !Number.isSafeInteger(livreId) || livreId < 1) return null;
  try {
    return await listerMouvementsLivre(bibliothequeId, livreId);
  } catch (e) {
    console.error("mouvementsLivreAssocie :", e);
    return null;
  }
}

/** Ajustement − / + de la quantité d'un livre dans CETTE bibliothèque (mouvement enregistré, jamais négatif). */
export async function ajusterQuantiteAssocie(bibliothequeId: number, livreId: number, quantiteAttendue: number, nouvelle: string): Promise<ResultatQuantite> {
  await exigerUtilisateur();
  if (!Number.isSafeInteger(bibliothequeId) || bibliothequeId < 1 || !Number.isSafeInteger(livreId) || livreId < 1) return { statut: "erreur", erreur: "notFound" };
  const r = await ajusterStockAssocie(bibliothequeId, livreId, quantiteAttendue, nouvelle);
  if (r.statut === "succes" ? r.modifiee : r.erreur === "stockChanged") {
    rafraichir(bibliothequeId);
    // Le stock de l'Entrepôt change aussi (+ : sortie, − : retour)
    revalidatePath("/entrepot");
    revalidatePath("/entrepot/livres");
  }
  return r;
}

/** Variation du dernier mouvement d'un livre de CETTE bibliothèque (null : aucun ; « erreur » : lecture impossible). */
export async function dernierMouvementAssocie(bibliothequeId: number, livreId: number): Promise<number | null | "erreur"> {
  await exigerUtilisateur();
  if (!Number.isSafeInteger(bibliothequeId) || bibliothequeId < 1 || !Number.isSafeInteger(livreId) || livreId < 1) return "erreur";
  try {
    return await dernierMouvementLivreAssocie(bibliothequeId, livreId);
  } catch (e) {
    console.error("dernierMouvementAssocie :", e);
    return "erreur";
  }
}
