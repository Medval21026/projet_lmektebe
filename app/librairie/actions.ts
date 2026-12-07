"use server";

import { revalidatePath } from "next/cache";
import { BUCKET_LIVRES, supabaseServer } from "@/lib/supabase/server";
import {
  IMAGE_TAILLE_MAX,
  IMAGE_TYPES_ACCEPTES,
  TYPES_LIVRE,
  type ChampFormulaire,
  type CleErreur,
  type EtatAction,
  type TypeLivre,
} from "@/lib/livres/types";

/*
 * Server Actions de l'espace « Ma librairie » (tables *_librairie uniquement).
 * Les images vont dans le bucket « livres », sous le dossier librairie/.
 */

const DOSSIER_IMAGES = "librairie";
const CHEMIN_PAGE = "/librairie";

type DonneesLivre = { nom: string; categorie: string; type: TypeLivre; prixVente: number; image: File | null };

function erreur(erreurGlobale?: CleErreur, champs?: Partial<Record<ChampFormulaire, CleErreur>>): EtatAction {
  return { statut: "erreur", erreur: erreurGlobale, champs, jeton: Date.now() };
}

/** Lecture et validation du formulaire (les contrôles HTML ne suffisent pas). */
function lireFormulaire(form: FormData): { donnees?: DonneesLivre; champs?: Partial<Record<ChampFormulaire, CleErreur>> } {
  const champs: Partial<Record<ChampFormulaire, CleErreur>> = {};
  const nom = String(form.get("nom") ?? "").trim();
  const categorie = String(form.get("categorie") ?? "").trim().replace(/\s+/g, " ");
  const type = String(form.get("type") ?? "");
  const prixBrut = String(form.get("prixVente") ?? "").replace(",", ".").trim();
  const prixVente = Number(prixBrut);
  const fichier = form.get("image");
  const image = fichier instanceof File && fichier.size > 0 ? fichier : null;

  if (!nom) champs.nom = "nameRequired";
  if (!categorie) champs.categorie = "categoryRequired";
  if (!TYPES_LIVRE.includes(type as TypeLivre)) champs.type = "typeInvalid";
  if (prixBrut === "" || !Number.isFinite(prixVente) || prixVente < 0 || prixVente > 9_999_999_999) champs.prixVente = "priceInvalid";
  if (image && !(IMAGE_TYPES_ACCEPTES as readonly string[]).includes(image.type)) champs.image = "imageType";
  else if (image && image.size > IMAGE_TAILLE_MAX) champs.image = "imageSize";

  if (Object.keys(champs).length) return { champs };
  return { donnees: { nom, categorie, type: type as TypeLivre, prixVente: Math.round(prixVente * 100) / 100, image } };
}

/** Retrouve une catégorie par son nom (sans tenir compte de la casse), ou la crée. */
async function idCategorie(nom: string): Promise<number> {
  const db = supabaseServer();
  const trouver = async () => {
    const { data, error } = await db.from("categories").select("id, nom");
    if (error) throw error;
    return data.find((c) => c.nom.trim().toLowerCase() === nom.toLowerCase())?.id;
  };
  const existante = await trouver();
  if (existante) return existante;

  const { data, error } = await db.from("categories").insert({ nom }).select("id").single();
  if (!error) return data.id;
  if (error.code === "23505") {
    const creeEntreTemps = await trouver(); // créée en parallèle par un autre utilisateur
    if (creeEntreTemps) return creeEntreTemps;
  }
  throw error;
}

async function envoyerImage(image: File): Promise<string> {
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[image.type] ?? "img";
  const chemin = `${DOSSIER_IMAGES}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabaseServer()
    .storage.from(BUCKET_LIVRES)
    .upload(chemin, image, { contentType: image.type, upsert: false });
  if (error) throw error;
  return chemin;
}

async function supprimerImage(chemin: string | null | undefined): Promise<void> {
  if (!chemin) return;
  const { error } = await supabaseServer().storage.from(BUCKET_LIVRES).remove([chemin]);
  if (error) console.error("Image non supprimée du stockage :", chemin, error.message);
}

export async function creerLivreLibrairie(_etat: EtatAction, form: FormData): Promise<EtatAction> {
  const { donnees, champs } = lireFormulaire(form);
  if (!donnees) return erreur(undefined, champs);

  let cheminImage: string | null = null;
  try {
    const categorieId = await idCategorie(donnees.categorie);
    if (donnees.image) cheminImage = await envoyerImage(donnees.image);
    const { error } = await supabaseServer().from("livres_librairie").insert({
      nom: donnees.nom,
      categorie_id: categorieId,
      type: donnees.type,
      prix_vente: donnees.prixVente,
      image_url: cheminImage,
    });
    if (error) throw error;
  } catch (e) {
    console.error("creerLivreLibrairie :", e);
    await supprimerImage(cheminImage); // pas d'image orpheline si l'insertion échoue
    return erreur("generic");
  }

  revalidatePath(CHEMIN_PAGE);
  return { statut: "succes", nom: donnees.nom, jeton: Date.now() };
}

export async function modifierLivreLibrairie(id: number, _etat: EtatAction, form: FormData): Promise<EtatAction> {
  const { donnees, champs } = lireFormulaire(form);
  if (!donnees) return erreur(undefined, champs);

  const db = supabaseServer();
  const { data: actuel, error: lecture } = await db.from("livres_librairie").select("image_url").eq("id", id).maybeSingle();
  if (lecture) return erreur("generic");
  if (!actuel) return erreur("notFound");

  let nouvelleImage: string | null = null;
  try {
    const categorieId = await idCategorie(donnees.categorie);
    if (donnees.image) nouvelleImage = await envoyerImage(donnees.image);
    const { error } = await db
      .from("livres_librairie")
      .update({
        nom: donnees.nom,
        categorie_id: categorieId,
        type: donnees.type,
        prix_vente: donnees.prixVente,
        ...(nouvelleImage ? { image_url: nouvelleImage } : {}),
      })
      .eq("id", id);
    if (error) throw error;
  } catch (e) {
    console.error("modifierLivreLibrairie :", e);
    await supprimerImage(nouvelleImage);
    return erreur("generic");
  }

  if (nouvelleImage) await supprimerImage(actuel.image_url); // l'ancienne image n'est plus utilisée
  revalidatePath(CHEMIN_PAGE);
  return { statut: "succes", nom: donnees.nom, jeton: Date.now() };
}

export async function supprimerLivreLibrairie(id: number): Promise<EtatAction> {
  const { data, error } = await supabaseServer()
    .from("livres_librairie")
    .delete()
    .eq("id", id)
    .select("nom, image_url")
    .maybeSingle();

  if (error) {
    // 23503 : le livre a des achats, ventes ou mouvements (historique protégé)
    if (error.code === "23503") return erreur("bookInUse");
    console.error("supprimerLivreLibrairie :", error);
    return erreur("generic");
  }
  if (!data) return erreur("notFound");

  await supprimerImage(data.image_url);
  revalidatePath(CHEMIN_PAGE);
  return { statut: "succes", nom: data.nom, jeton: Date.now() };
}
