"use server";

import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { enregistrerVenteLibrairie } from "@/lib/livres/vente-librairie";
import {
  NOM_LIVRE_LONGUEUR_MAX,
  TELEPHONE_LONGUEUR_MAX,
  VENDEUR_LONGUEUR_MAX,
  type ChampAchat,
  type ChampDemande,
  type CleErreurDemande,
  type DonneesAchat,
  type ResultatAchat,
  type ResultatAnnulation,
  type ResultatDemande,
} from "@/lib/livres/demandes-types";
import { QUANTITE_MAX, TYPES_LIVRE, type ResultatVente, type TypeLivre } from "@/lib/livres/types";

/*
 * Server Actions des achats pour clients (Ma librairie uniquement).
 * Achat et annulation : fonctions SQL transactionnelles (livre, achat, lignes
 * et mouvements ensemble). Vente : la même que le bouton « Vendre ».
 */

const PRIX_MAX = 9_999_999_999;

function rafraichirPages() {
  revalidatePath("/librairie");
  revalidatePath("/librairie/livres");
  revalidatePath("/librairie/demandes-clients");
}

const espaces = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

function lireEntier(brut: unknown): number | null {
  const texte = String(brut ?? "").trim();
  const n = Number(texte);
  return /^\d+$/.test(texte) && n >= 1 && n <= QUANTITE_MAX ? n : null;
}

/** Prix : vide -> undefined ; invalide -> null. */
function lirePrix(brut: unknown): number | null | undefined {
  const texte = String(brut ?? "").replace(",", ".").trim();
  if (texte === "") return undefined;
  const n = Number(texte);
  return /^\d+(\.\d{1,2})?$/.test(texte) && n <= PRIX_MAX ? n : null;
}

export type SaisieDemande = { telephone: string; nomLivre: string; quantite: string; prixConvenu: string };

/** Nouvelle demande d'un client : état « en attente » (aucun achat ni vente comptés). */
export async function creerDemandeClient(saisie: SaisieDemande): Promise<ResultatDemande> {
  const champs: Partial<Record<ChampDemande, CleErreurDemande>> = {};
  const telephone = espaces(saisie.telephone) || null;
  const nomLivre = espaces(saisie.nomLivre);
  const quantite = lireEntier(saisie.quantite);
  const prixConvenu = lirePrix(saisie.prixConvenu);

  if (telephone && (!/^\+?[\d\s()-]+$/.test(telephone) || telephone.length > TELEPHONE_LONGUEUR_MAX || !/\d/.test(telephone))) champs.telephone = "phoneInvalid";
  if (!nomLivre || nomLivre.length > NOM_LIVRE_LONGUEUR_MAX) champs.nomLivre = "bookNameRequired";
  if (quantite === null) champs.quantite = "quantityInvalid";
  if (prixConvenu === null) champs.prixConvenu = "agreedPriceInvalid";
  if (Object.keys(champs).length) return { statut: "erreur", champs };

  const { error } = await supabaseServer().from("demandes_clients_librairie").insert({
    telephone_client: telephone,
    nom_livre: nomLivre,
    quantite_demandee: quantite!,
    prix_convenu: prixConvenu ?? null,
  });
  if (error) { console.error("creerDemandeClient :", error); return { statut: "erreur", erreur: "generic" }; }

  rafraichirPages();
  return { statut: "succes", nomLivre };
}

/** Achat du livre demandé (et, sur confirmation explicite, ajout du supplément aux « Livres de commerce »). */
export async function acheterDemandeClient(id: number, saisie: DonneesAchat): Promise<ResultatAchat> {
  const champs: Partial<Record<ChampAchat, CleErreurDemande>> = {};
  const quantite = lireEntier(saisie.quantite);
  const prixAchat = lirePrix(saisie.prixAchat);
  const prixVente = lirePrix(saisie.prixVente);
  const type = saisie.type;
  const vendeur = espaces(saisie.vendeur) || null;

  if (quantite === null) champs.quantite = "purchaseQuantityInvalid";
  if (prixAchat === null || prixAchat === undefined) champs.prixAchat = "purchasePriceInvalid";
  if (prixVente === null) champs.prixVente = "salePriceInvalid";
  if (!TYPES_LIVRE.includes(type as TypeLivre)) champs.type = "typeInvalid";
  if (vendeur && vendeur.length > VENDEUR_LONGUEUR_MAX) champs.vendeur = "sellerInvalid";

  const db = supabaseServer();
  const { data: demande, error: lecture } = await db
    .from("suivi_demandes_clients_librairie")
    .select("nom_livre, quantite_demandee, statut")
    .eq("id", id)
    .maybeSingle();
  if (lecture) { console.error("acheterDemandeClient :", lecture); return { statut: "erreur", erreur: "generic" }; }
  if (!demande) return { statut: "erreur", erreur: "notFound" };
  if (demande.statut !== "en_attente") return { statut: "erreur", erreur: "stateChanged" };

  // Exemplaires supplémentaires : jamais ajoutés sans choix explicite
  const supplement = quantite !== null ? Math.max(0, quantite - (demande.quantite_demandee ?? 0)) : 0;
  if (supplement > 0 && typeof saisie.ajouterSupplement !== "boolean") champs.supplement = "supplementChoiceRequired";
  if (Object.keys(champs).length) return { statut: "erreur", champs };

  const ajouter = supplement > 0 && saisie.ajouterSupplement === true;
  const { error } = await db.rpc("enregistrer_achat_demande_client_librairie", {
    p_demande_id: id,
    p_quantite_achetee: quantite!,
    p_prix_achat: prixAchat!,
    p_type: type as TypeLivre,
    ...(prixVente != null ? { p_prix_vente: prixVente } : {}),
    ...(vendeur ? { p_vendeur: vendeur } : {}),
    p_ajouter_supplement: ajouter,
  });
  if (error) {
    if (error.code === "55000") return { statut: "erreur", erreur: "stateChanged" }; // déjà achetée ou annulée entre-temps
    if (error.code === "P0002") return { statut: "erreur", erreur: "notFound" };
    console.error("acheterDemandeClient :", error);
    return { statut: "erreur", erreur: "generic" };
  }

  rafraichirPages();
  return { statut: "succes", nomLivre: demande.nom_livre ?? "", quantiteAchetee: quantite!, quantiteSupplementaire: supplement, supplementAjoute: ajouter };
}

/**
 * Vente au client : la vente habituelle de Ma librairie (même code que « Vendre »),
 * sur le livre réservé de la demande. L'état de la demande se met à jour tout seul.
 */
export async function vendreDemandeClient(livreId: number, quantite: string, prix: string): Promise<ResultatVente> {
  const { data: demande, error } = await supabaseServer()
    .from("suivi_demandes_clients_librairie")
    .select("statut")
    .eq("livre_id", livreId)
    .maybeSingle();
  if (error) { console.error("vendreDemandeClient :", error); return { statut: "erreur", erreur: "generic" }; }
  if (!demande || demande.statut === "annule" || demande.statut === "en_attente") return { statut: "erreur", erreur: "notFound" };

  const resultat = await enregistrerVenteLibrairie(livreId, quantite, prix);
  if (resultat.statut === "succes") rafraichirPages();
  return resultat;
}

/** Annulation (avant toute vente au client) ; les exemplaires déjà achetés rejoignent les « Livres de commerce ». */
export async function annulerDemandeClient(id: number): Promise<ResultatAnnulation> {
  const db = supabaseServer();
  const { data: demande, error: lecture } = await db
    .from("suivi_demandes_clients_librairie")
    .select("nom_livre, statut, livre_id")
    .eq("id", id)
    .maybeSingle();
  if (lecture) { console.error("annulerDemandeClient :", lecture); return { statut: "erreur", erreur: "generic" }; }
  if (!demande) return { statut: "erreur", erreur: "notFound" };
  if (demande.statut !== "en_attente" && demande.statut !== "achete") {
    return { statut: "erreur", erreur: demande.statut === "annule" ? "stateChanged" : "alreadyDelivered" };
  }

  let exemplaires = 0;
  if (demande.livre_id !== null) {
    const { data } = await db.from("stocks_librairie").select("quantite").eq("livre_id", demande.livre_id).maybeSingle();
    exemplaires = data?.quantite ?? 0;
  }

  const { error } = await db.rpc("annuler_demande_client_librairie", { p_demande_id: id });
  if (error) {
    if (error.code === "55000") return { statut: "erreur", erreur: "alreadyDelivered" };
    if (error.code === "P0002") return { statut: "erreur", erreur: "notFound" };
    console.error("annulerDemandeClient :", error);
    return { statut: "erreur", erreur: "generic" };
  }

  rafraichirPages();
  return { statut: "succes", nomLivre: demande.nom_livre ?? "", exemplairesLiberes: exemplaires };
}
