"use server";

import { exigerUtilisateur } from "@/lib/supabase/auth";

import { revalidatePath } from "next/cache";
import { enregistrerSeuilsEspace } from "@/lib/livres/seuils";
import { lireSeuils, type ResultatSeuils } from "@/lib/livres/seuils-types";
import { dernierMouvement } from "@/lib/livres/mouvements";
import { BUCKET_LIVRES, supabaseServer } from "@/lib/supabase/server";
import { enregistrerVenteLibrairie } from "@/lib/livres/vente-librairie";
import { enregistrerAchatMultiple } from "@/lib/livres/achat-multiple";
import type { ResultatAchatMultiple, SaisieAchatMultiple } from "@/lib/livres/achat-multiple-types";
import {
  EDITION_LONGUEUR_MAX,
  IMAGE_TAILLE_MAX,
  IMAGE_TYPES_ACCEPTES,
  QUANTITE_MAX,
  TYPES_LIVRE,
  estPropriete,
  type ChampFormulaire,
  type ProprieteLivre,
  type ResultatQuantite,
  type ResultatVente,
  type CleErreur,
  type EtatAction,
  type TypeLivre,
} from "@/lib/livres/types";

/*
 * Server Actions de l'espace « Ma librairie » (tables *_librairie uniquement).
 * Les images vont dans le bucket « livres », sous le dossier librairie/.
 */

const DOSSIER_IMAGES = "librairie";
/** Pages de l'espace à rafraîchir après une modification (statistiques, livres). */
function rafraichirPages() {
  revalidatePath("/librairie");
  revalidatePath("/librairie/livres");
}

type DonneesLivre = { nom: string; type: TypeLivre; edition: string | null; propriete: ProprieteLivre | null; prixVente: number; image: File | null };

function erreur(erreurGlobale?: CleErreur, champs?: Partial<Record<ChampFormulaire, CleErreur>>): EtatAction {
  return { statut: "erreur", erreur: erreurGlobale, champs, jeton: Date.now() };
}

/** Lecture et validation du formulaire (les contrôles HTML ne suffisent pas). */
function lireFormulaire(form: FormData): { donnees?: DonneesLivre; champs?: Partial<Record<ChampFormulaire, CleErreur>> } {
  const champs: Partial<Record<ChampFormulaire, CleErreur>> = {};
  const nom = String(form.get("nom") ?? "").trim();
  const type = String(form.get("type") ?? "");
  // Facultative : vide = null ; espaces multiples réduits
  const edition = String(form.get("edition") ?? "").replace(/\s+/g, " ").trim() || null;
  // Facultative : absente ou vide = non précisée (null)
  const proprieteBrute = String(form.get("propriete") ?? "");
  const prixBrut = String(form.get("prixVente") ?? "").replace(",", ".").trim();
  const prixVente = Number(prixBrut);
  const fichier = form.get("image");
  const image = fichier instanceof File && fichier.size > 0 ? fichier : null;

  if (!nom) champs.nom = "nameRequired";
  if (!TYPES_LIVRE.includes(type as TypeLivre)) champs.type = "typeInvalid";
  if (edition && edition.length > EDITION_LONGUEUR_MAX) champs.edition = "editionTooLong";
  if (proprieteBrute !== "" && !estPropriete(proprieteBrute)) champs.propriete = "ownershipInvalid";
  if (prixBrut === "" || !Number.isFinite(prixVente) || prixVente < 0 || prixVente > 9_999_999_999) champs.prixVente = "priceInvalid";
  if (image && !(IMAGE_TYPES_ACCEPTES as readonly string[]).includes(image.type)) champs.image = "imageType";
  else if (image && image.size > IMAGE_TAILLE_MAX) champs.image = "imageSize";

  if (Object.keys(champs).length) return { champs };
  return { donnees: { nom, type: type as TypeLivre, edition, propriete: estPropriete(proprieteBrute) ? proprieteBrute : null, prixVente: Math.round(prixVente * 100) / 100, image } };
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
  await exigerUtilisateur();
  const { donnees, champs } = lireFormulaire(form);
  if (!donnees) return erreur(undefined, champs);

  let cheminImage: string | null = null;
  try {
    if (donnees.image) cheminImage = await envoyerImage(donnees.image);
    const { error } = await supabaseServer().from("livres_librairie").insert({
      nom: donnees.nom,
      type: donnees.type,
      edition: donnees.edition,
      propriete: donnees.propriete,
      prix_vente: donnees.prixVente,
      image_url: cheminImage,
    });
    if (error) throw error;
  } catch (e) {
    console.error("creerLivreLibrairie :", e);
    await supprimerImage(cheminImage); // pas d'image orpheline si l'insertion échoue
    return erreur("generic");
  }

  rafraichirPages();
  return { statut: "succes", nom: donnees.nom, jeton: Date.now() };
}

export async function modifierLivreLibrairie(id: number, _etat: EtatAction, form: FormData): Promise<EtatAction> {
  await exigerUtilisateur();
  const { donnees, champs } = lireFormulaire(form);
  if (!donnees) return erreur(undefined, champs);

  const db = supabaseServer();
  const { data: actuel, error: lecture } = await db.from("livres_librairie").select("image_url").eq("id", id).maybeSingle();
  if (lecture) return erreur("generic");
  if (!actuel) return erreur("notFound");

  let nouvelleImage: string | null = null;
  try {
    if (donnees.image) nouvelleImage = await envoyerImage(donnees.image);
    const { error } = await db
      .from("livres_librairie")
      .update({
        nom: donnees.nom,
        type: donnees.type,
        edition: donnees.edition,
        propriete: donnees.propriete,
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
  rafraichirPages();
  return { statut: "succes", nom: donnees.nom, jeton: Date.now() };
}

/**
 * Fixe la quantité d'un livre, gérée livre par livre (hors modale d'ajout).
 * La quantité n'est jamais écrite directement : la différence est enregistrée
 * comme mouvement d'« ajustement », que le trigger applique à stocks_librairie
 * (historique conservé, quantité jamais négative).
 * `quantiteAttendue` est la valeur vue par l'utilisateur : si le stock a changé
 * entre-temps (vente, achat…), rien n'est enregistré et la valeur réelle est renvoyée.
 */
export async function ajusterQuantiteLibrairie(id: number, quantiteAttendue: number, nouvelleBrute: string): Promise<ResultatQuantite> {
  await exigerUtilisateur();
  const texte = String(nouvelleBrute ?? "").trim();
  const nouvelle = Number(texte);
  if (!/^\d+$/.test(texte) || nouvelle > QUANTITE_MAX) return { statut: "erreur", erreur: "quantityInvalid" };

  const db = supabaseServer();
  const { data: livre, error: lecture } = await db
    .from("livres_librairie")
    .select("nom, stock:stocks_librairie(quantite)")
    .eq("id", id)
    .maybeSingle();
  if (lecture) { console.error("ajusterQuantiteLibrairie :", lecture); return { statut: "erreur", erreur: "generic" }; }
  if (!livre) return { statut: "erreur", erreur: "notFound" };

  const actuelle = livre.stock?.quantite ?? 0;
  if (actuelle !== quantiteAttendue) {
    rafraichirPages();
    return { statut: "erreur", erreur: "stockChanged", quantiteActuelle: actuelle };
  }
  const delta = nouvelle - actuelle;
  if (delta === 0) return { statut: "succes", nom: livre.nom, quantite: actuelle, modifiee: false };

  const { error } = await db
    .from("mouvements_stock")
    .insert({ systeme: "librairie", livre_id: id, type_mouvement: "ajustement", quantite: delta });
  if (error) {
    // 23514 : le trigger refuse un stock négatif (stock modifié au même instant)
    if (error.code === "23514") return { statut: "erreur", erreur: "stockChanged" };
    console.error("ajusterQuantiteLibrairie :", error);
    return { statut: "erreur", erreur: "generic" };
  }

  rafraichirPages();
  return { statut: "succes", nom: livre.nom, quantite: nouvelle, modifiee: true };
}

/**
 * Vend `quantite` exemplaires d'un livre au prix unitaire saisi.
 * Le prix unitaire est libre (≥ 0) : il peut être inférieur (remise) ou supérieur
 * au prix de vente du livre ; il est figé sur la ligne de vente.
 * La vente passe par la RPC transactionnelle enregistrer_vente_librairie : en-tête,
 * ligne (prix figé) et mouvement de sortie, qui met à jour le stock (jamais négatif).
 */
/** Vente d'un livre (bouton « Vendre ») : même enregistrement que la vente à un client. */
export async function vendreLivreLibrairie(id: number, quantiteBrute: string, prixBrut: string): Promise<ResultatVente> {
  await exigerUtilisateur();
  const resultat = await enregistrerVenteLibrairie(id, quantiteBrute, prixBrut);
  if (resultat.statut === "succes") rafraichirPages();
  return resultat;
}

export async function supprimerLivreLibrairie(id: number): Promise<EtatAction> {
  await exigerUtilisateur();
  // Livre ajouté par groupe : supprimé AVEC son achat (fonction SQL contrôlée,
  // migration 20261219090000), refusé s'il a déjà été vendu
  const db = supabaseServer();
  const { data: livre, error: lecture } = await db.from("livres_librairie").select("nom, ajout_groupe").eq("id", id).maybeSingle();
  if (lecture) { console.error("supprimerLivreLibrairie :", lecture); return erreur("generic"); }
  if (!livre) return erreur("notFound");
  if (livre.ajout_groupe) {
    const { data: image, error: suppression } = await db.rpc("supprimer_livre_ajout_groupe_librairie", { p_livre_id: id });
    if (suppression) {
      if (suppression.code === "DT002") return erreur("bookSold");
      if (suppression.code === "P0002") return erreur("notFound");
      console.error("supprimerLivreLibrairie (ajout par groupe) :", suppression);
      return erreur("generic");
    }
    await supprimerImage(image);
    rafraichirPages();
    revalidatePath("/mouvements");
    return { statut: "succes", nom: livre.nom, jeton: Date.now() };
  }

  const { data, error } = await db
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
  rafraichirPages();
  return { statut: "succes", nom: data.nom, jeton: Date.now() };
}

/**
 * Plusieurs livres en une opération (bouton « Ajouter plusieurs livres ») :
 * un seul achat, stock et historique mis à jour, tout ou rien.
 */
export async function enregistrerPlusieursLivresLibrairie(saisie: SaisieAchatMultiple): Promise<ResultatAchatMultiple> {
  await exigerUtilisateur();
  const resultat = await enregistrerAchatMultiple(saisie);
  if (resultat.statut === "succes") {
    rafraichirPages();
    revalidatePath("/mouvements");
  }
  return resultat;
}

/** Fenêtre « Quantité » : variation du dernier mouvement de ce livre (librairie uniquement), null si aucun, « erreur » si la lecture échoue. */
export async function dernierMouvementLibrairie(id: number): Promise<number | null | "erreur"> {
  await exigerUtilisateur();
  try {
    return await dernierMouvement("librairie", id);
  } catch (e) {
    console.error("dernierMouvementLibrairie :", e);
    return "erreur"; // affiché comme indisponible, jamais comme « Aucun mouvement »
  }
}

/**
 * Seuils de stock PROPRES à Ma librairie (rupture, stock faible) : l'Entrepôt et les
 * Bibliothèques partenaires gardent les leurs. Les quantités des livres ne changent pas.
 */
export async function modifierSeuilsLibrairie(rupture: string, faible: string): Promise<ResultatSeuils> {
  await exigerUtilisateur();
  const lu = lireSeuils(String(rupture ?? ""), String(faible ?? ""));
  if (!lu.ok) return { statut: "erreur", erreur: lu.erreur };
  const r = await enregistrerSeuilsEspace("librairie", lu.seuils);
  if (r.statut === "succes") rafraichirPages();
  return r;
}
