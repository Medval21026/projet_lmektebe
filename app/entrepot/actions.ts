"use server";

import { revalidatePath } from "next/cache";
import { BUCKET_LIVRES, supabaseServer } from "@/lib/supabase/server";
import { enregistrerVenteEntrepot } from "@/lib/livres/entrepot";
import type { LigneVenteMultiple, ResultatVenteMultiple } from "@/lib/livres/entrepot-types";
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
  type ResultatVente,
  type TypeLivre,
} from "@/lib/livres/types";

/*
 * Server Actions de l'« Entrepôt » (tables *_entrepot et mouvements « entrepot » uniquement).
 * Aucune de ces actions ne lit ni n'écrit Ma librairie ou les bibliothèques partenaires.
 * Le stock n'est jamais écrit directement : ajustements et ventes passent par
 * mouvements_stock, dont le trigger met à jour stocks_entrepot (jamais négatif).
 * Images : bucket « livres », dossier entrepot/.
 */

const DOSSIER_IMAGES = "entrepot";

/** Pages de l'entrepôt à rafraîchir après une modification. */
function rafraichir() {
  revalidatePath("/entrepot");
  revalidatePath("/entrepot/livres");
  revalidatePath("/entrepot/ventes");
  revalidatePath("/entrepot/mouvements");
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

/** Vente d'un livre (bouton « Vendre » de sa carte). */
export async function vendreLivreEntrepot(id: number, quantiteBrute: string, prixBrut: string): Promise<ResultatVente> {
  const resultat = await enregistrerVenteEntrepot(id, quantiteBrute, prixBrut);
  if (resultat.statut === "succes") rafraichir();
  return resultat;
}

/**
 * Vente de plusieurs livres de l'entrepôt en UNE vente (sans client ni PDF) :
 * fonction existante enregistrer_vente_entrepot, tout ou rien. Le prix de chaque
 * ligne est figé sur la ligne ; la fiche du livre n'est pas modifiée.
 */
export async function vendrePlusieursLivresEntrepot(lignesBrutes: LigneVenteMultiple[]): Promise<ResultatVenteMultiple> {
  const brutes = Array.isArray(lignesBrutes) ? lignesBrutes : [];
  if (brutes.length === 0) return { statut: "erreur", erreur: "noBooks" };
  const vus = new Set<number>();
  const lignes: { livreId: number; quantite: number; prix: number }[] = [];
  for (const l of brutes) {
    const livreId = Number(l?.livreId);
    if (!Number.isSafeInteger(livreId) || livreId < 1) return { statut: "erreur", erreur: "bookNotFound" };
    if (vus.has(livreId)) return { statut: "erreur", erreur: "duplicateBook", livreId };
    vus.add(livreId);
    const q = String(l.quantite ?? "").trim();
    const quantite = Number(q);
    if (!/^\d+$/.test(q) || quantite < 1 || quantite > QUANTITE_MAX) return { statut: "erreur", erreur: "quantityInvalid", livreId };
    const p = String(l.prix ?? "").replace(",", ".").trim();
    const prix = Number(p);
    if (!/^\d+(\.\d{1,2})?$/.test(p) || prix > 9_999_999_999) return { statut: "erreur", erreur: "priceInvalid", livreId };
    lignes.push({ livreId, quantite, prix });
  }

  const db = supabaseServer();
  // Livres de l'ENTREPÔT uniquement, et leur stock actuel
  const { data: livres, error: lecture } = await db.from("livres_entrepot").select("id, stock:stocks_entrepot(quantite)").in("id", lignes.map((l) => l.livreId));
  if (lecture) { console.error("vendrePlusieursLivresEntrepot :", lecture); return { statut: "erreur", erreur: "generic" }; }
  const stocks = new Map((livres ?? []).map((l) => [l.id, l.stock?.quantite ?? 0]));
  for (const l of lignes) {
    if (!stocks.has(l.livreId)) return { statut: "erreur", erreur: "bookNotFound", livreId: l.livreId };
    if (l.quantite > stocks.get(l.livreId)!) return { statut: "erreur", erreur: "stockInsufficient", livreId: l.livreId, stockActuel: stocks.get(l.livreId) };
  }

  const { data: venteId, error } = await db.rpc("enregistrer_vente_entrepot", {
    p_lignes: lignes.map((l) => ({ livre_id: l.livreId, quantite: l.quantite, prix_unitaire: l.prix })),
  });
  if (error) {
    // 23514 : stock devenu insuffisant entre-temps -> rien n'est enregistré
    if (error.code === "23514") return { statut: "erreur", erreur: "stockInsufficient" };
    console.error("vendrePlusieursLivresEntrepot :", error);
    return { statut: "erreur", erreur: "generic" };
  }
  rafraichir();
  return {
    statut: "succes",
    venteId: Number(venteId),
    livres: lignes.length,
    exemplaires: lignes.reduce((s, l) => s + l.quantite, 0),
    total: Math.round(lignes.reduce((s, l) => s + l.quantite * Math.round(l.prix * 100), 0)) / 100,
  };
}
