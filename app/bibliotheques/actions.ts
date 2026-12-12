"use server";

import { exigerUtilisateur } from "@/lib/supabase/auth";

import { revalidatePath } from "next/cache";
import { enregistrerSeuilsBibliotheque } from "@/lib/livres/seuils";
import { lireSeuils, type ResultatSeuils } from "@/lib/livres/seuils-types";
import { dernierMouvement } from "@/lib/livres/mouvements";
import { BUCKET_LIVRES, supabaseServer } from "@/lib/supabase/server";
import {
  NOM_BIBLIOTHEQUE_MAX,
  TELEPHONE_BIBLIOTHEQUE_MAX,
  lireCommission,
  type ChampBibliotheque,
  type LigneVenteGroupeAutres,
  type ResultatVenteGroupeAutres,
  type CleErreurBibliotheque,
  type EtatBibliotheque,
} from "@/lib/livres/autres-types";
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
import { apercuReglement, enregistrerPdfReglement, lireReglement, preparerEnvoiPdfReglement, reglerBibliotheque } from "@/lib/livres/reglements";
import type { Reglement, ResultatApercu, ResultatEnvoiReglement, ResultatPdfReglement, ResultatReglement } from "@/lib/livres/reglements-types";

/*
 * Server Actions de « Bibliothèques des autres » (tables *_autres uniquement).
 * Chaque livre appartient à UNE bibliothèque ; le stock passe par les dépôts,
 * ventes et ajustements (mouvements). La commission de chaque vente est figée
 * par la base au taux en vigueur : changer le taux ne modifie pas le passé.
 * Images : bucket « livres », dossiers autres/ (livres) et bibliotheques/ (logos).
 */

const rafraichir = (bibliothequeId?: number) => {
  revalidatePath("/bibliotheques");
  if (bibliothequeId) revalidatePath(`/bibliotheques/${bibliothequeId}`);
  revalidatePath("/mouvements");
};

async function envoyerImage(image: File, dossier: string): Promise<string> {
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[image.type] ?? "img";
  const chemin = `${dossier}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabaseServer().storage.from(BUCKET_LIVRES).upload(chemin, image, { contentType: image.type, upsert: false });
  if (error) throw error;
  return chemin;
}

async function supprimerImage(chemin: string | null | undefined): Promise<void> {
  if (!chemin) return;
  const { error } = await supabaseServer().storage.from(BUCKET_LIVRES).remove([chemin]);
  if (error) console.error("Image non supprimée du stockage :", chemin, error.message);
}

function lireImage(form: FormData, cle: string): { image: File | null; erreur?: "imageType" | "imageSize" } {
  const fichier = form.get(cle);
  const image = fichier instanceof File && fichier.size > 0 ? fichier : null;
  if (image && !(IMAGE_TYPES_ACCEPTES as readonly string[]).includes(image.type)) return { image, erreur: "imageType" };
  if (image && image.size > IMAGE_TAILLE_MAX) return { image, erreur: "imageSize" };
  return { image };
}

/* ---------------- Bibliothèques ---------------- */

const erreurBibliotheque = (erreur?: CleErreurBibliotheque, champs?: Partial<Record<ChampBibliotheque, CleErreurBibliotheque>>): EtatBibliotheque =>
  ({ statut: "erreur", erreur, champs, jeton: Date.now() });

function lireBibliotheque(form: FormData) {
  const champs: Partial<Record<ChampBibliotheque, CleErreurBibliotheque>> = {};
  const nom = String(form.get("nom") ?? "").replace(/\s+/g, " ").trim();
  const telephone = String(form.get("telephone") ?? "").replace(/\s+/g, " ").trim();
  const commission = lireCommission(String(form.get("commission") ?? ""));
  const { image, erreur } = lireImage(form, "logo");
  if (!nom) champs.nom = "nameRequired";
  else if (nom.length > NOM_BIBLIOTHEQUE_MAX) champs.nom = "nameTooLong";
  if (telephone && (!/^[+\d\s().-]+$/.test(telephone) || !/\d/.test(telephone) || telephone.length > TELEPHONE_BIBLIOTHEQUE_MAX)) champs.telephone = "phoneInvalid";
  if (!Number.isFinite(commission)) champs.commission = "commissionInvalid";
  if (erreur) champs.logo = erreur;
  return Object.keys(champs).length ? { champs } : { donnees: { nom, telephone: telephone || null, commission, logo: image } };
}

export async function creerBibliothequeAutres(_etat: EtatBibliotheque, form: FormData): Promise<EtatBibliotheque> {
  await exigerUtilisateur();
  const { donnees, champs } = lireBibliotheque(form);
  if (!donnees) return erreurBibliotheque(undefined, champs);
  let logo: string | null = null;
  try {
    if (donnees.logo) logo = await envoyerImage(donnees.logo, "bibliotheques");
    const { data, error } = await supabaseServer().from("bibliotheques_autres")
      .insert({ nom: donnees.nom, telephone: donnees.telephone, pourcentage_commission: donnees.commission, logo_url: logo })
      .select("id").single();
    if (error) throw error;
    rafraichir();
    return { statut: "succes", nom: donnees.nom, id: data.id, jeton: Date.now() };
  } catch (e) {
    console.error("creerBibliothequeAutres :", e);
    await supprimerImage(logo);
    return erreurBibliotheque("generic");
  }
}

/** Modification : le nouveau taux ne s'applique qu'aux ventes futures (taux figé sur chaque vente). */
export async function modifierBibliothequeAutres(id: number, _etat: EtatBibliotheque, form: FormData): Promise<EtatBibliotheque> {
  await exigerUtilisateur();
  const { donnees, champs } = lireBibliotheque(form);
  if (!donnees) return erreurBibliotheque(undefined, champs);
  const db = supabaseServer();
  const { data: actuelle, error: lecture } = await db.from("bibliotheques_autres").select("logo_url").eq("id", id).maybeSingle();
  if (lecture) return erreurBibliotheque("generic");
  if (!actuelle) return erreurBibliotheque("notFound");
  let logo: string | null = null;
  try {
    if (donnees.logo) logo = await envoyerImage(donnees.logo, "bibliotheques");
    const { error } = await db.from("bibliotheques_autres")
      .update({ nom: donnees.nom, telephone: donnees.telephone, pourcentage_commission: donnees.commission, ...(logo ? { logo_url: logo } : {}) })
      .eq("id", id);
    if (error) throw error;
  } catch (e) {
    console.error("modifierBibliothequeAutres :", e);
    await supprimerImage(logo);
    return erreurBibliotheque("generic");
  }
  if (logo) await supprimerImage(actuelle.logo_url);
  rafraichir(id);
  return { statut: "succes", nom: donnees.nom, id, jeton: Date.now() };
}

/* ---------------- Livres d'une bibliothèque ---------------- */

const erreurLivre = (erreurGlobale?: CleErreur, champs?: Partial<Record<ChampFormulaire, CleErreur>>): EtatAction =>
  ({ statut: "erreur", erreur: erreurGlobale, champs, jeton: Date.now() });

/** Aujourd'hui (AAAA-MM-JJ) à l'heure de Nouakchott. */
const aujourdhui = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nouakchott", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

function lireLivre(form: FormData, avecDepot: boolean) {
  const champs: Partial<Record<ChampFormulaire, CleErreur>> = {};
  const nom = String(form.get("nom") ?? "").replace(/\s+/g, " ").trim();
  const type = String(form.get("type") ?? "");
  const edition = String(form.get("edition") ?? "").replace(/\s+/g, " ").trim() || null;
  const prixBrut = String(form.get("prixVente") ?? "").replace(",", ".").trim();
  const prixVente = Number(prixBrut);
  const { image, erreur } = lireImage(form, "image");
  if (!nom) champs.nom = "nameRequired";
  if (!TYPES_LIVRE.includes(type as TypeLivre)) champs.type = "typeInvalid";
  if (edition && edition.length > EDITION_LONGUEUR_MAX) champs.edition = "editionTooLong";
  if (prixBrut === "" || !Number.isFinite(prixVente) || prixVente < 0 || prixVente > 9_999_999_999) champs.prixVente = "priceInvalid";
  if (erreur) champs.image = erreur;
  let quantite = 0, date = "";
  if (avecDepot) {
    const q = String(form.get("quantiteDepot") ?? "").trim();
    quantite = Number(q);
    if (!/^\d+$/.test(q) || quantite < 1 || quantite > QUANTITE_MAX) champs.quantiteDepot = "depositQuantityInvalid";
    date = String(form.get("dateDepot") ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || date > aujourdhui()) champs.dateDepot = "dateInvalid";
  }
  if (Object.keys(champs).length) return { champs };
  return { donnees: { nom, type: type as TypeLivre, edition, prixVente: Math.round(prixVente * 100) / 100, image, quantite, date } };
}

/** Nouveau livre de CETTE bibliothèque + son premier dépôt (quantité, date), en une opération. */
export async function creerLivreAutres(bibliothequeId: number, _etat: EtatAction, form: FormData): Promise<EtatAction> {
  await exigerUtilisateur();
  const { donnees, champs } = lireLivre(form, true);
  if (!donnees) return erreurLivre(undefined, champs);
  let image: string | null = null;
  try {
    if (donnees.image) image = await envoyerImage(donnees.image, "autres");
    // Date de dépôt : midi à Nouakchott (UTC+0), le jour choisi
    const { error } = await supabaseServer().rpc("creer_livre_depot_autres", {
      p_bibliotheque_id: bibliothequeId,
      p_nom: donnees.nom,
      p_type: donnees.type,
      p_edition: donnees.edition ?? "",
      p_prix_vente: donnees.prixVente,
      // Pas d'image : null explicite (la fonction SQL attend le paramètre)
      p_image_url: image as string,
      p_quantite: donnees.quantite,
      p_date_depot: donnees.date === aujourdhui() ? new Date().toISOString() : `${donnees.date}T12:00:00Z`,
    });
    if (error) {
      if (error.code === "23503") { await supprimerImage(image); return erreurLivre("notFound"); }
      throw error;
    }
  } catch (e) {
    console.error("creerLivreAutres :", e);
    await supprimerImage(image);
    return erreurLivre("generic");
  }
  rafraichir(bibliothequeId);
  return { statut: "succes", nom: donnees.nom, jeton: Date.now() };
}

/** Modification d'un livre (nom, type, édition, prix, image) ; le prix ne change pas les ventes passées. */
export async function modifierLivreAutres(bibliothequeId: number, id: number, _etat: EtatAction, form: FormData): Promise<EtatAction> {
  await exigerUtilisateur();
  const { donnees, champs } = lireLivre(form, false);
  if (!donnees) return erreurLivre(undefined, champs);
  const db = supabaseServer();
  const { data: actuel, error: lecture } = await db.from("livres_autres").select("image_url").eq("id", id).eq("bibliotheque_id", bibliothequeId).maybeSingle();
  if (lecture) return erreurLivre("generic");
  if (!actuel) return erreurLivre("notFound");
  let image: string | null = null;
  try {
    if (donnees.image) image = await envoyerImage(donnees.image, "autres");
    const { error } = await db.from("livres_autres")
      .update({ nom: donnees.nom, type: donnees.type, edition: donnees.edition, prix_vente: donnees.prixVente, ...(image ? { image_url: image } : {}) })
      .eq("id", id).eq("bibliotheque_id", bibliothequeId);
    if (error) throw error;
  } catch (e) {
    console.error("modifierLivreAutres :", e);
    await supprimerImage(image);
    return erreurLivre("generic");
  }
  if (image) await supprimerImage(actuel.image_url);
  rafraichir(bibliothequeId);
  return { statut: "succes", nom: donnees.nom, jeton: Date.now() };
}

/** Suppression (migration 20261221090000) : refusée si le livre a déjà été vendu. */
export async function supprimerLivreAutres(id: number): Promise<EtatAction> {
  await exigerUtilisateur();
  const db = supabaseServer();
  const { data: livre, error: lecture } = await db.from("livres_autres").select("nom, bibliotheque_id").eq("id", id).maybeSingle();
  if (lecture) return erreurLivre("generic");
  if (!livre) return erreurLivre("notFound");
  const { data: image, error } = await db.rpc("supprimer_livre_autres", { p_livre_id: id });
  if (error) {
    if (error.code === "DT002") return erreurLivre("bookSold");
    if (error.code === "P0002") return erreurLivre("notFound");
    console.error("supprimerLivreAutres :", error);
    return erreurLivre("generic");
  }
  await supprimerImage(image);
  rafraichir(livre.bibliotheque_id);
  return { statut: "succes", nom: livre.nom, jeton: Date.now() };
}

/**
 * Quantité : un ajout est un nouveau DÉPÔT de la bibliothèque (daté de maintenant,
 * compté dans « quantité déposée ») ; un retrait est un mouvement d'ajustement.
 * Si le stock a changé entre-temps, rien n'est enregistré.
 */
export async function ajusterQuantiteAutres(id: number, quantiteAttendue: number, nouvelleBrute: string): Promise<ResultatQuantite> {
  await exigerUtilisateur();
  const texte = String(nouvelleBrute ?? "").trim();
  const nouvelle = Number(texte);
  if (!/^\d+$/.test(texte) || nouvelle > QUANTITE_MAX) return { statut: "erreur", erreur: "quantityInvalid" };
  const db = supabaseServer();
  const { data: livre, error: lecture } = await db.from("livres_autres").select("nom, bibliotheque_id, stock:stocks_autres(quantite)").eq("id", id).maybeSingle();
  if (lecture) { console.error("ajusterQuantiteAutres :", lecture); return { statut: "erreur", erreur: "generic" }; }
  if (!livre) return { statut: "erreur", erreur: "notFound" };
  const actuelle = livre.stock?.quantite ?? 0;
  if (actuelle !== quantiteAttendue) { rafraichir(livre.bibliotheque_id); return { statut: "erreur", erreur: "stockChanged", quantiteActuelle: actuelle }; }
  const delta = nouvelle - actuelle;
  if (delta === 0) return { statut: "succes", nom: livre.nom, quantite: actuelle, modifiee: false };

  const { error } = delta > 0
    ? await db.rpc("enregistrer_depot_autres", { p_bibliotheque_id: livre.bibliotheque_id, p_lignes: [{ livre_id: id, quantite: delta }] })
    : await db.from("mouvements_stock").insert({ systeme: "autres", livre_id: id, type_mouvement: "ajustement", quantite: delta });
  if (error) {
    if (error.code === "23514") return { statut: "erreur", erreur: "stockChanged" };
    console.error("ajusterQuantiteAutres :", error);
    return { statut: "erreur", erreur: "generic" };
  }
  rafraichir(livre.bibliotheque_id);
  return { statut: "succes", nom: livre.nom, quantite: nouvelle, modifiee: true };
}

/** Vente d'un livre d'une bibliothèque : commission au taux en vigueur, figé sur la ligne de vente. */
export async function vendreLivreAutres(id: number, quantiteBrute: string, prixBrut: string): Promise<ResultatVente> {
  await exigerUtilisateur();
  const texteQuantite = String(quantiteBrute ?? "").trim();
  const quantite = Number(texteQuantite);
  if (!/^\d+$/.test(texteQuantite) || quantite < 1 || quantite > QUANTITE_MAX) return { statut: "erreur", erreur: "saleQuantityInvalid" };
  const textePrix = String(prixBrut ?? "").replace(",", ".").trim();
  const prix = Number(textePrix);
  if (!/^\d+(\.\d{1,2})?$/.test(textePrix) || !Number.isFinite(prix) || prix > 9_999_999_999) return { statut: "erreur", erreur: "salePriceInvalid" };

  const db = supabaseServer();
  const { data: livre, error: lecture } = await db.from("livres_autres").select("nom, bibliotheque_id, stock:stocks_autres(quantite)").eq("id", id).maybeSingle();
  if (lecture) { console.error("vendreLivreAutres :", lecture); return { statut: "erreur", erreur: "generic" }; }
  if (!livre) return { statut: "erreur", erreur: "notFound" };
  const stock = livre.stock?.quantite ?? 0;
  if (quantite > stock) return { statut: "erreur", erreur: "stockInsufficient", stockActuel: stock };

  const { data: venteId, error } = await db.rpc("enregistrer_vente_livres_autres", { p_lignes: [{ livre_id: id, quantite, prix_unitaire: prix }] });
  if (error) {
    if (error.code === "23514") {
      const { data } = await db.from("stocks_autres").select("quantite").eq("livre_id", id).maybeSingle();
      return { statut: "erreur", erreur: "stockInsufficient", stockActuel: data?.quantite };
    }
    console.error("vendreLivreAutres :", error);
    return { statut: "erreur", erreur: "generic" };
  }
  // Ligne enregistrée : taux figé, commission et part de la bibliothèque calculés par la base
  const { data: ligne } = await db.from("details_ventes_livres_autres")
    .select("pourcentage_commission, montant_commission, montant_proprietaire").eq("vente_id", venteId).eq("livre_id", id).maybeSingle();
  rafraichir(livre.bibliotheque_id);
  return {
    statut: "succes", nom: livre.nom, quantite, prixUnitaire: prix, total: Math.round(prix * quantite * 100) / 100, stockRestant: stock - quantite,
    commission: ligne ? { taux: Number(ligne.pourcentage_commission), montant: Number(ligne.montant_commission), bibliotheque: Number(ligne.montant_proprietaire) } : undefined,
  };
}

/**
 * Vente par groupe dans UNE bibliothèque : plusieurs de ses livres en une seule
 * vente (fonction existante enregistrer_vente_livres_autres : tout ou rien,
 * commission figée sur chaque ligne au taux de la bibliothèque).
 */
export async function vendreGroupeAutres(bibliothequeId: number, lignesBrutes: LigneVenteGroupeAutres[]): Promise<ResultatVenteGroupeAutres> {
  await exigerUtilisateur();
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
  // Livres de CETTE bibliothèque uniquement, et leur stock actuel
  const { data: livres, error: lecture } = await db.from("livres_autres")
    .select("id, stock:stocks_autres(quantite)").eq("bibliotheque_id", bibliothequeId).in("id", lignes.map((l) => l.livreId));
  if (lecture) { console.error("vendreGroupeAutres :", lecture); return { statut: "erreur", erreur: "generic" }; }
  const stocks = new Map((livres ?? []).map((l) => [l.id, l.stock?.quantite ?? 0]));
  for (const l of lignes) {
    if (!stocks.has(l.livreId)) return { statut: "erreur", erreur: "bookNotFound", livreId: l.livreId };
    if (l.quantite > stocks.get(l.livreId)!) return { statut: "erreur", erreur: "stockInsufficient", livreId: l.livreId, stockActuel: stocks.get(l.livreId) };
  }

  const { data: venteId, error } = await db.rpc("enregistrer_vente_livres_autres", {
    p_lignes: lignes.map((l) => ({ livre_id: l.livreId, quantite: l.quantite, prix_unitaire: l.prix })),
  });
  if (error) {
    // 23514 : stock devenu insuffisant entre-temps -> rien n'est enregistré
    if (error.code === "23514") return { statut: "erreur", erreur: "stockInsufficient" };
    console.error("vendreGroupeAutres :", error);
    return { statut: "erreur", erreur: "generic" };
  }
  const { data: details } = await db.from("details_ventes_livres_autres")
    .select("quantite, montant_total, montant_commission, montant_proprietaire, pourcentage_commission").eq("vente_id", venteId);
  const somme = (cle: "montant_total" | "montant_commission" | "montant_proprietaire") => Math.round((details ?? []).reduce((s, d) => s + Number(d[cle]), 0) * 100) / 100;
  rafraichir(bibliothequeId);
  return {
    statut: "succes",
    livres: lignes.length,
    exemplaires: lignes.reduce((s, l) => s + l.quantite, 0),
    total: somme("montant_total"),
    commission: somme("montant_commission"),
    bibliotheque: somme("montant_proprietaire"),
    taux: Number(details?.[0]?.pourcentage_commission ?? 0),
  };
}

/* ------------------------------------------------------------------------- */
/* Règlement périodique (« Faire le règlement ») : voir lib/livres/reglements */
/* ------------------------------------------------------------------------- */

/** Aperçu de la confirmation (rien n'est enregistré : « Annuler » ne change rien). */
export async function apercuReglementAction(bibliothequeId: number): Promise<ResultatApercu> {
  await exigerUtilisateur();
  return apercuReglement(Number(bibliothequeId));
}

/** Enregistre le règlement confirmé (une transaction, sans doublon), puis rafraîchit la page. */
export async function faireReglementAction(bibliothequeId: number, derniereLigne: number, totalVentes: number): Promise<ResultatReglement> {
  await exigerUtilisateur();
  const r = await reglerBibliotheque(Number(bibliothequeId), Number(derniereLigne), Number(totalVentes));
  if (r.statut === "succes" || r.erreur === "alreadySettled") { rafraichir(Number(bibliothequeId)); revalidatePath("/rapports"); }
  return r;
}

/** Règlement déjà enregistré (régénération de son PDF). */
export async function lireReglementAction(bibliothequeId: number, id: number): Promise<Reglement | null> {
  await exigerUtilisateur();
  try {
    return await lireReglement(Number(bibliothequeId), Number(id));
  } catch (e) {
    console.error("lireReglementAction :", e);
    return null;
  }
}

export async function preparerEnvoiPdfReglementAction(bibliothequeId: number, id: number): Promise<ResultatEnvoiReglement> {
  await exigerUtilisateur();
  return preparerEnvoiPdfReglement(Number(bibliothequeId), Number(id));
}

export async function enregistrerPdfReglementAction(bibliothequeId: number, id: number): Promise<ResultatPdfReglement> {
  await exigerUtilisateur();
  const r = await enregistrerPdfReglement(Number(bibliothequeId), Number(id));
  if (r.statut === "succes") { revalidatePath(`/bibliotheques/${Number(bibliothequeId)}`); revalidatePath("/rapports"); }
  return r;
}

/** Fenêtre « Quantité » : variation du dernier mouvement de ce livre (autres uniquement), null si aucun, « erreur » si la lecture échoue. */
export async function dernierMouvementAutres(id: number): Promise<number | null | "erreur"> {
  await exigerUtilisateur();
  try {
    return await dernierMouvement("autres", id);
  } catch (e) {
    console.error("dernierMouvementAutres :", e);
    return "erreur"; // affiché comme indisponible, jamais comme « Aucun mouvement »
  }
}

/**
 * Seuils de stock PROPRES à UNE bibliothèque partenaire : les autres bibliothèques,
 * l'Entrepôt et Ma librairie gardent les leurs. Les quantités des livres ne changent pas.
 */
export async function modifierSeuilsBibliotheque(bibliothequeId: number, rupture: string, faible: string): Promise<ResultatSeuils> {
  await exigerUtilisateur();
  if (!Number.isSafeInteger(bibliothequeId) || bibliothequeId <= 0) return { statut: "erreur", erreur: "notFound" };
  const lu = lireSeuils(String(rupture ?? ""), String(faible ?? ""));
  if (!lu.ok) return { statut: "erreur", erreur: lu.erreur };
  const r = await enregistrerSeuilsBibliotheque(bibliothequeId, lu.seuils);
  if (r.statut === "succes") rafraichir(bibliothequeId);
  return r;
}
