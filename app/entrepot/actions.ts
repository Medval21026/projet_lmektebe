"use server";

import { exigerUtilisateur } from "@/lib/supabase/auth";

import { revalidatePath } from "next/cache";
import { enregistrerSeuilsEspace } from "@/lib/livres/seuils";
import { lireSeuils, type ResultatSeuils } from "@/lib/livres/seuils-types";
import { dernierMouvement } from "@/lib/livres/mouvements";
import { BUCKET_LIVRES, supabaseServer } from "@/lib/supabase/server";
import { attacherPdfVenteGroupeEntrepot, enregistrerVenteGroupeEntrepot } from "@/lib/livres/entrepot";
import type { ResultatPdf, ResultatVenteGroupe, SaisieVenteGroupe } from "@/lib/livres/vente-groupe-types";
import {
  EDITION_LONGUEUR_MAX,
  IMAGE_TAILLE_MAX,
  IMAGE_TYPES_ACCEPTES,
  QUANTITE_MAX,
  TYPES_LIVRE,
  type ChampFormulaire,
  type CleErreur,
  type EtatAction,
  type ResultatQuantite,
  type TypeLivre,
} from "@/lib/livres/types";

/*
 * Server Actions de l'« Entrepôt » (tables *_entrepot et mouvements « entrepot » uniquement).
 * Aucune de ces actions ne lit ni n'écrit Ma librairie ou les bibliothèques partenaires.
 * Le stock n'est jamais écrit directement : ajustements et ventes (par groupe) passent par
 * mouvements_stock, dont le trigger met à jour stocks_entrepot (jamais négatif).
 * Images : bucket « livres », dossier entrepot/.
 */

const DOSSIER_IMAGES = "entrepot";

/** Pages de l'entrepôt à rafraîchir après une modification. */
function rafraichir() {
  revalidatePath("/entrepot");
  revalidatePath("/entrepot/livres");
  revalidatePath("/entrepot/ventes");
}

const erreur = (erreurGlobale?: CleErreur, champs?: Partial<Record<ChampFormulaire, CleErreur>>): EtatAction =>
  ({ statut: "erreur", erreur: erreurGlobale, champs, jeton: Date.now() });

type DonneesLivre = { nom: string; type: TypeLivre; edition: string | null; prixVente: number; image: File | null };

/** Lecture et validation du formulaire (les contrôles HTML ne suffisent pas). */
function lireFormulaire(form: FormData): { donnees?: DonneesLivre; champs?: Partial<Record<ChampFormulaire, CleErreur>> } {
  const champs: Partial<Record<ChampFormulaire, CleErreur>> = {};
  const nom = String(form.get("nom") ?? "").replace(/\s+/g, " ").trim();
  const type = String(form.get("type") ?? "");
  const edition = String(form.get("edition") ?? "").replace(/\s+/g, " ").trim() || null;
  const prixBrut = String(form.get("prixVente") ?? "").replace(",", ".").trim();
  const prixVente = Number(prixBrut);
  const fichier = form.get("image");
  const image = fichier instanceof File && fichier.size > 0 ? fichier : null;

  if (!nom) champs.nom = "nameRequired";
  if (!TYPES_LIVRE.includes(type as TypeLivre)) champs.type = "typeInvalid";
  if (edition && edition.length > EDITION_LONGUEUR_MAX) champs.edition = "editionTooLong";
  if (prixBrut === "" || !Number.isFinite(prixVente) || prixVente < 0 || prixVente > 9_999_999_999) champs.prixVente = "priceInvalid";
  if (image && !(IMAGE_TYPES_ACCEPTES as readonly string[]).includes(image.type)) champs.image = "imageType";
  else if (image && image.size > IMAGE_TAILLE_MAX) champs.image = "imageSize";

  if (Object.keys(champs).length) return { champs };
  return { donnees: { nom, type: type as TypeLivre, edition, prixVente: Math.round(prixVente * 100) / 100, image } };
}

async function envoyerImage(image: File): Promise<string> {
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[image.type] ?? "img";
  const chemin = `${DOSSIER_IMAGES}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabaseServer().storage.from(BUCKET_LIVRES).upload(chemin, image, { contentType: image.type, upsert: false });
  if (error) throw error;
  return chemin;
}

async function supprimerImage(chemin: string | null | undefined): Promise<void> {
  if (!chemin) return;
  const { error } = await supabaseServer().storage.from(BUCKET_LIVRES).remove([chemin]);
  if (error) console.error("Image non supprimée du stockage :", chemin, error.message);
}

/** Nouveau livre de l'entrepôt (un seul à la fois) ; son stock est créé à 0 par la base. */
export async function creerLivreEntrepot(_etat: EtatAction, form: FormData): Promise<EtatAction> {
  await exigerUtilisateur();
  const { donnees, champs } = lireFormulaire(form);
  if (!donnees) return erreur(undefined, champs);
  let cheminImage: string | null = null;
  try {
    if (donnees.image) cheminImage = await envoyerImage(donnees.image);
    const { error } = await supabaseServer().from("livres_entrepot").insert({
      nom: donnees.nom, type: donnees.type, edition: donnees.edition, prix_vente: donnees.prixVente, image_url: cheminImage,
    });
    if (error) throw error;
  } catch (e) {
    console.error("creerLivreEntrepot :", e);
    await supprimerImage(cheminImage); // pas d'image orpheline si l'insertion échoue
    return erreur("generic");
  }
  rafraichir();
  return { statut: "succes", nom: donnees.nom, jeton: Date.now() };
}

/** Modification d'un livre (nom, type, édition, prix, image) ; le prix ne change pas les ventes passées. */
export async function modifierLivreEntrepot(id: number, _etat: EtatAction, form: FormData): Promise<EtatAction> {
  await exigerUtilisateur();
  const { donnees, champs } = lireFormulaire(form);
  if (!donnees) return erreur(undefined, champs);
  const db = supabaseServer();
  const { data: actuel, error: lecture } = await db.from("livres_entrepot").select("image_url").eq("id", id).maybeSingle();
  if (lecture) { console.error("modifierLivreEntrepot :", lecture); return erreur("generic"); }
  if (!actuel) return erreur("notFound");
  let nouvelleImage: string | null = null;
  try {
    if (donnees.image) nouvelleImage = await envoyerImage(donnees.image);
    const { error } = await db.from("livres_entrepot")
      .update({ nom: donnees.nom, type: donnees.type, edition: donnees.edition, prix_vente: donnees.prixVente, ...(nouvelleImage ? { image_url: nouvelleImage } : {}) })
      .eq("id", id);
    if (error) throw error;
  } catch (e) {
    console.error("modifierLivreEntrepot :", e);
    await supprimerImage(nouvelleImage);
    return erreur("generic");
  }
  if (nouvelleImage) await supprimerImage(actuel.image_url); // l'ancienne image n'est plus utilisée
  rafraichir();
  return { statut: "succes", nom: donnees.nom, jeton: Date.now() };
}

/**
 * Suppression d'un livre : la base la refuse (23503) dès que le livre a un
 * mouvement de stock ou une vente, pour ne jamais effacer d'historique.
 */
export async function supprimerLivreEntrepot(id: number): Promise<EtatAction> {
  await exigerUtilisateur();
  const { data, error } = await supabaseServer().from("livres_entrepot").delete().eq("id", id).select("nom, image_url").maybeSingle();
  if (error) {
    if (error.code === "23503") return erreur("bookInUse");
    console.error("supprimerLivreEntrepot :", error);
    return erreur("generic");
  }
  if (!data) return erreur("notFound");
  await supprimerImage(data.image_url);
  rafraichir();
  return { statut: "succes", nom: data.nom, jeton: Date.now() };
}

/**
 * Fixe la quantité d'un livre : l'écart est enregistré comme mouvement
 * d'« ajustement » de l'entrepôt (positif = entrée, négatif = correction).
 * `quantiteAttendue` est la valeur vue par l'utilisateur : si le stock a changé
 * entre-temps (vente…), rien n'est enregistré et la valeur réelle est renvoyée.
 */
export async function ajusterQuantiteEntrepot(id: number, quantiteAttendue: number, nouvelleBrute: string): Promise<ResultatQuantite> {
  await exigerUtilisateur();
  const texte = String(nouvelleBrute ?? "").trim();
  const nouvelle = Number(texte);
  if (!/^\d+$/.test(texte) || nouvelle > QUANTITE_MAX) return { statut: "erreur", erreur: "quantityInvalid" };

  const db = supabaseServer();
  const { data: livre, error: lecture } = await db.from("livres_entrepot").select("nom, stock:stocks_entrepot(quantite)").eq("id", id).maybeSingle();
  if (lecture) { console.error("ajusterQuantiteEntrepot :", lecture); return { statut: "erreur", erreur: "generic" }; }
  if (!livre) return { statut: "erreur", erreur: "notFound" };

  const actuelle = livre.stock?.quantite ?? 0;
  if (actuelle !== quantiteAttendue) { rafraichir(); return { statut: "erreur", erreur: "stockChanged", quantiteActuelle: actuelle }; }
  const delta = nouvelle - actuelle;
  if (delta === 0) return { statut: "succes", nom: livre.nom, quantite: actuelle, modifiee: false };

  const { error } = await db.from("mouvements_stock").insert({ systeme: "entrepot", livre_id: id, type_mouvement: "ajustement", quantite: delta });
  if (error) {
    // 23514 : le trigger refuse un stock négatif (stock modifié au même instant)
    if (error.code === "23514") return { statut: "erreur", erreur: "stockChanged" };
    console.error("ajusterQuantiteEntrepot :", error);
    return { statut: "erreur", erreur: "generic" };
  }
  rafraichir();
  return { statut: "succes", nom: livre.nom, quantite: nouvelle, modifiee: true };
}

/**
 * Vente par groupe de l'entrepôt (la seule vente de l'entrepôt) : un client,
 * plusieurs livres, une vente ; le PDF est ensuite généré et enregistré.
 */
export async function vendreParGroupeEntrepot(saisie: SaisieVenteGroupe): Promise<ResultatVenteGroupe> {
  await exigerUtilisateur();
  const resultat = await enregistrerVenteGroupeEntrepot(saisie);
  if (resultat.statut === "succes") rafraichir();
  return resultat;
}

/** PDF généré dans le navigateur après la vente, enregistré une seule fois (au nom du client). */
export async function enregistrerPdfVenteGroupeEntrepot(id: number, form: FormData): Promise<ResultatPdf> {
  await exigerUtilisateur();
  const resultat = await attacherPdfVenteGroupeEntrepot(id, form.get("pdf"));
  if (resultat.statut === "succes") revalidatePath("/entrepot/ventes");
  return resultat;
}

/** Fenêtre « Quantité » : variation du dernier mouvement de ce livre (entrepot uniquement), null si aucun, « erreur » si la lecture échoue. */
export async function dernierMouvementEntrepot(id: number): Promise<number | null | "erreur"> {
  await exigerUtilisateur();
  try {
    return await dernierMouvement("entrepot", id);
  } catch (e) {
    console.error("dernierMouvementEntrepot :", e);
    return "erreur"; // affiché comme indisponible, jamais comme « Aucun mouvement »
  }
}

/**
 * Seuils de stock PROPRES à l'Entrepôt (rupture, stock faible) : Ma librairie et les
 * Bibliothèques partenaires gardent les leurs. Les quantités des livres ne changent pas.
 */
export async function modifierSeuilsEntrepot(rupture: string, faible: string): Promise<ResultatSeuils> {
  await exigerUtilisateur();
  const lu = lireSeuils(String(rupture ?? ""), String(faible ?? ""));
  if (!lu.ok) return { statut: "erreur", erreur: lu.erreur };
  const r = await enregistrerSeuilsEspace("entrepot", lu.seuils);
  if (r.statut === "succes") rafraichir();
  return r;
}
