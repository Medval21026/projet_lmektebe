"use server";

import { revalidatePath } from "next/cache";
import { BUCKET_LIVRES, supabaseServer } from "@/lib/supabase/server";
import {
  EDITION_LONGUEUR_MAX,
  IMAGE_TAILLE_MAX,
  IMAGE_TYPES_ACCEPTES,
  QUANTITE_MAX,
  TYPES_LIVRE,
  type ChampFormulaire,
  type ResultatQuantite,
  type ResultatVente,
  type CleErreur,
  type EtatAction,
  type TypeLivre,
  type Categorie,
} from "@/lib/livres/types";
import { normaliserNom, trouverCategorie } from "@/lib/livres/categories";

/*
 * Server Actions de l'espace « Ma librairie » (tables *_librairie uniquement).
 * Les images vont dans le bucket « livres », sous le dossier librairie/.
 */

const DOSSIER_IMAGES = "librairie";
/** Pages de l'espace à rafraîchir après une modification (statistiques, catégories, livres). */
function rafraichirPages() {
  revalidatePath("/librairie");
  revalidatePath("/librairie/livres");
  revalidatePath("/librairie/livres/[categorieId]", "page");
}

type DonneesLivre = { nom: string; categorieId: number; type: TypeLivre; edition: string | null; prixVente: number; image: File | null };

function erreur(erreurGlobale?: CleErreur, champs?: Partial<Record<ChampFormulaire, CleErreur>>): EtatAction {
  return { statut: "erreur", erreur: erreurGlobale, champs, jeton: Date.now() };
}

/** Lecture et validation du formulaire (les contrôles HTML ne suffisent pas). */
function lireFormulaire(form: FormData): { donnees?: DonneesLivre; champs?: Partial<Record<ChampFormulaire, CleErreur>> } {
  const champs: Partial<Record<ChampFormulaire, CleErreur>> = {};
  const nom = String(form.get("nom") ?? "").trim();
  const categorieId = Number(form.get("categorieId"));
  const type = String(form.get("type") ?? "");
  // Facultative : vide = null ; espaces multiples réduits
  const edition = String(form.get("edition") ?? "").replace(/\s+/g, " ").trim() || null;
  const prixBrut = String(form.get("prixVente") ?? "").replace(",", ".").trim();
  const prixVente = Number(prixBrut);
  const fichier = form.get("image");
  const image = fichier instanceof File && fichier.size > 0 ? fichier : null;

  if (!nom) champs.nom = "nameRequired";
  if (!Number.isInteger(categorieId) || categorieId <= 0) champs.categorie = "categoryRequired";
  if (!TYPES_LIVRE.includes(type as TypeLivre)) champs.type = "typeInvalid";
  if (edition && edition.length > EDITION_LONGUEUR_MAX) champs.edition = "editionTooLong";
  if (prixBrut === "" || !Number.isFinite(prixVente) || prixVente < 0 || prixVente > 9_999_999_999) champs.prixVente = "priceInvalid";
  if (image && !(IMAGE_TYPES_ACCEPTES as readonly string[]).includes(image.type)) champs.image = "imageType";
  else if (image && image.size > IMAGE_TAILLE_MAX) champs.image = "imageSize";

  if (Object.keys(champs).length) return { champs };
  return { donnees: { nom, categorieId, type: type as TypeLivre, edition, prixVente: Math.round(prixVente * 100) / 100, image } };
}

/** Vérifie que la catégorie appartient bien à l'espace « Ma librairie ». */
async function categorieExiste(id: number): Promise<boolean> {
  const { data, error } = await supabaseServer().from("categories_librairie").select("id").eq("id", id).maybeSingle();
  if (error) throw error;
  return data !== null;
}

async function lireCategories(): Promise<Categorie[]> {
  const { data, error } = await supabaseServer().from("categories_librairie").select("id, nom_ar, nom_fr");
  if (error) throw error;
  return data.map((c) => ({ id: c.id, nomAr: c.nom_ar, nomFr: c.nom_fr }));
}

export type ResultatCategorie =
  | { statut: "succes"; categorie: Categorie; existait: boolean }
  | { statut: "erreur"; erreur: CleErreur };

/**
 * Crée une catégorie dans « Ma librairie » (noms arabe ET français requis).
 * Si l'un des noms existe déjà (casse, espaces, accents et tashkil ignorés),
 * la catégorie existante est renvoyée au lieu de créer un doublon.
 */
export async function creerCategorieLibrairie(nomArBrut: string, nomFrBrut: string): Promise<ResultatCategorie> {
  const nomAr = normaliserNom(String(nomArBrut ?? "")).slice(0, 100);
  const nomFr = normaliserNom(String(nomFrBrut ?? "")).slice(0, 100);
  if (!nomAr || !nomFr) return { statut: "erreur", erreur: "categoryNamesRequired" };

  try {
    const existante = trouverCategorie(await lireCategories(), nomAr, nomFr);
    if (existante) return { statut: "succes", categorie: existante, existait: true };

    const { data, error } = await supabaseServer()
      .from("categories_librairie")
      .insert({ nom_ar: nomAr, nom_fr: nomFr })
      .select("id, nom_ar, nom_fr")
      .single();
    if (error) {
      if (error.code === "23505") {
        // créée au même moment par un autre utilisateur
        const creeEntreTemps = trouverCategorie(await lireCategories(), nomAr, nomFr);
        if (creeEntreTemps) return { statut: "succes", categorie: creeEntreTemps, existait: true };
      }
      throw error;
    }
    rafraichirPages();
    return { statut: "succes", categorie: { id: data.id, nomAr: data.nom_ar, nomFr: data.nom_fr }, existait: false };
  } catch (e) {
    console.error("creerCategorieLibrairie :", e);
    return { statut: "erreur", erreur: "generic" };
  }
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
    if (!(await categorieExiste(donnees.categorieId))) return erreur(undefined, { categorie: "categoryRequired" });
    if (donnees.image) cheminImage = await envoyerImage(donnees.image);
    const { error } = await supabaseServer().from("livres_librairie").insert({
      nom: donnees.nom,
      categorie_id: donnees.categorieId,
      type: donnees.type,
      edition: donnees.edition,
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
  const { donnees, champs } = lireFormulaire(form);
  if (!donnees) return erreur(undefined, champs);

  const db = supabaseServer();
  const { data: actuel, error: lecture } = await db.from("livres_librairie").select("image_url").eq("id", id).maybeSingle();
  if (lecture) return erreur("generic");
  if (!actuel) return erreur("notFound");

  let nouvelleImage: string | null = null;
  try {
    if (!(await categorieExiste(donnees.categorieId))) return erreur(undefined, { categorie: "categoryRequired" });
    if (donnees.image) nouvelleImage = await envoyerImage(donnees.image);
    const { error } = await db
      .from("livres_librairie")
      .update({
        nom: donnees.nom,
        categorie_id: donnees.categorieId,
        type: donnees.type,
        edition: donnees.edition,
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
export async function vendreLivreLibrairie(id: number, quantiteBrute: string, prixBrut: string): Promise<ResultatVente> {
  const texteQuantite = String(quantiteBrute ?? "").trim();
  const quantite = Number(texteQuantite);
  if (!/^\d+$/.test(texteQuantite) || quantite < 1 || quantite > QUANTITE_MAX) return { statut: "erreur", erreur: "saleQuantityInvalid" };

  const textePrix = String(prixBrut ?? "").replace(",", ".").trim();
  const prix = Number(textePrix);
  if (!/^\d+(\.\d{1,2})?$/.test(textePrix) || !Number.isFinite(prix) || prix > 9_999_999_999) return { statut: "erreur", erreur: "salePriceInvalid" };

  const db = supabaseServer();
  const { data: livre, error: lecture } = await db
    .from("livres_librairie")
    .select("nom, stock:stocks_librairie(quantite)")
    .eq("id", id)
    .maybeSingle();
  if (lecture) { console.error("vendreLivreLibrairie :", lecture); return { statut: "erreur", erreur: "generic" }; }
  if (!livre) return { statut: "erreur", erreur: "notFound" };

  const stock = livre.stock?.quantite ?? 0;
  if (quantite > stock) return { statut: "erreur", erreur: "stockInsufficient", stockActuel: stock };

  const { error } = await db.rpc("enregistrer_vente_librairie", {
    p_lignes: [{ livre_id: id, quantite, prix_unitaire: prix }],
  });
  if (error) {
    // 23514 : stock devenu insuffisant entre la lecture et la vente -> rien n'est enregistré
    if (error.code === "23514") {
      const { data } = await db.from("stocks_librairie").select("quantite").eq("livre_id", id).maybeSingle();
      return { statut: "erreur", erreur: "stockInsufficient", stockActuel: data?.quantite };
    }
    console.error("vendreLivreLibrairie :", error);
    return { statut: "erreur", erreur: "generic" };
  }

  rafraichirPages();
  return { statut: "succes", nom: livre.nom, quantite, prixUnitaire: prix, total: Math.round(prix * quantite * 100) / 100, stockRestant: stock - quantite };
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
  rafraichirPages();
  return { statut: "succes", nom: data.nom, jeton: Date.now() };
}
