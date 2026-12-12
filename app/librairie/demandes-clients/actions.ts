"use server";

import { exigerUtilisateur } from "@/lib/supabase/auth";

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
  type ResultatLiberation,
  type ResultatSuppression,
  type ResultatAjoutCommerce,
} from "@/lib/livres/demandes-types";
import { QUANTITE_MAX, TYPES_LIVRE, type ResultatVente, type TypeLivre } from "@/lib/livres/types";

/*
 * Server Actions des achats pour clients (Ma librairie uniquement).
 * Achat, annulation et libération du reste : fonctions SQL transactionnelles
 * (livre, achat, lignes et mouvements ensemble). Les exemplaires qui vont dans
 * « Les livres de commerce » rejoignent le livre du même nom s'il existe.
 * Vente : la même que le bouton « Vendre ».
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

/** Lecture et validation d'une saisie de demande (création ou modification). */
function lireSaisie(saisie: SaisieDemande) {
  const champs: Partial<Record<ChampDemande, CleErreurDemande>> = {};
  const telephone = espaces(saisie.telephone) || null;
  const nomLivre = espaces(saisie.nomLivre);
  const quantite = lireEntier(saisie.quantite);
  const prixConvenu = lirePrix(saisie.prixConvenu);

  if (telephone && (!/^\+?[\d\s()-]+$/.test(telephone) || telephone.length > TELEPHONE_LONGUEUR_MAX || !/\d/.test(telephone))) champs.telephone = "phoneInvalid";
  if (!nomLivre || nomLivre.length > NOM_LIVRE_LONGUEUR_MAX) champs.nomLivre = "bookNameRequired";
  if (quantite === null) champs.quantite = "quantityInvalid";
  if (prixConvenu === null) champs.prixConvenu = "agreedPriceInvalid";
  return { champs, telephone, nomLivre, quantite, prixConvenu };
}

/** Nouvelle demande d'un client : état « en attente » (aucun achat ni vente comptés). */
export async function creerDemandeClient(saisie: SaisieDemande): Promise<ResultatDemande> {
  await exigerUtilisateur();
  const { champs, telephone, nomLivre, quantite, prixConvenu } = lireSaisie(saisie);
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

/**
 * Modification d'une demande, selon son état :
 *  - « En attente » : livre, téléphone, quantité et prix convenu ;
 *  - après l'achat (Acheté / Partiellement livré) : téléphone et prix convenu
 *    seulement (le livre et la quantité sont liés à l'achat enregistré) ;
 *  - Annulé / Terminé : aucune modification.
 */
export async function modifierDemandeClient(id: number, saisie: SaisieDemande): Promise<ResultatDemande> {
  await exigerUtilisateur();
  const db = supabaseServer();
  const { data: demande, error: lecture } = await db
    .from("suivi_demandes_clients_librairie")
    .select("nom_livre, quantite_demandee, statut")
    .eq("id", id)
    .maybeSingle();
  if (lecture) { console.error("modifierDemandeClient :", lecture); return { statut: "erreur", erreur: "generic" }; }
  if (!demande) return { statut: "erreur", erreur: "notFound" };
  if (demande.statut === "annule" || demande.statut === "termine") return { statut: "erreur", erreur: "stateChanged" };

  const enAttente = demande.statut === "en_attente";
  // Après l'achat, le livre et la quantité ne sont pas modifiables : valeurs en base
  const { champs, telephone, nomLivre, quantite, prixConvenu } = lireSaisie(enAttente ? saisie : {
    ...saisie, nomLivre: demande.nom_livre ?? "", quantite: String(demande.quantite_demandee ?? ""),
  });
  if (Object.keys(champs).length) return { statut: "erreur", champs };

  const valeurs = enAttente
    ? { telephone_client: telephone, nom_livre: nomLivre, quantite_demandee: quantite!, prix_convenu: prixConvenu ?? null }
    : { telephone_client: telephone, prix_convenu: prixConvenu ?? null };
  // Garde contre un changement d'état entre-temps (achat ou annulation)
  let requete = db.from("demandes_clients_librairie").update(valeurs).eq("id", id).is("date_annulation", null).is("date_cloture", null);
  if (enAttente) requete = requete.is("achat_id", null);
  const { data: modifiees, error } = await requete.select("id");
  if (error) { console.error("modifierDemandeClient :", error); return { statut: "erreur", erreur: "generic" }; }
  if (!modifiees.length) return { statut: "erreur", erreur: "stateChanged" };

  rafraichirPages();
  return { statut: "succes", nomLivre: enAttente ? nomLivre : demande.nom_livre ?? "" };
}

/** Achat du livre demandé (et, sur confirmation explicite, ajout du supplément aux « Livres de commerce »). */
export async function acheterDemandeClient(id: number, saisie: DonneesAchat): Promise<ResultatAchat> {
  await exigerUtilisateur();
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
  await exigerUtilisateur();
  const { data: demande, error } = await supabaseServer()
    .from("suivi_demandes_clients_librairie")
    .select("statut, date_cloture")
    .eq("livre_id", livreId)
    .maybeSingle();
  if (error) { console.error("vendreDemandeClient :", error); return { statut: "erreur", erreur: "generic" }; }
  if (!demande || demande.statut === "annule" || demande.statut === "en_attente" || demande.date_cloture !== null) return { statut: "erreur", erreur: "notFound" };

  const resultat = await enregistrerVenteLibrairie(livreId, quantite, prix);
  if (resultat.statut === "succes") rafraichirPages();
  return resultat;
}

/** Annulation (avant toute vente au client) ; les exemplaires déjà achetés rejoignent les « Livres de commerce ». */
export async function annulerDemandeClient(id: number): Promise<ResultatAnnulation> {
  await exigerUtilisateur();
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
    if (error.code === "23514") return { statut: "erreur", erreur: "stateChanged" }; // stock modifié entre-temps
    if (error.code === "P0002") return { statut: "erreur", erreur: "notFound" };
    console.error("annulerDemandeClient :", error);
    return { statut: "erreur", erreur: "generic" };
  }

  rafraichirPages();
  return { statut: "succes", nomLivre: demande.nom_livre ?? "", exemplairesLiberes: exemplaires };
}

/**
 * « Libérer le reste » : après une livraison partielle (ou avec des exemplaires
 * supplémentaires gardés), les exemplaires encore réservés vont dans « Les livres
 * de commerce » (livre du même nom s'il existe) et la demande est clôturée.
 */
export async function libererResteDemandeClient(id: number): Promise<ResultatLiberation> {
  await exigerUtilisateur();
  const db = supabaseServer();
  const { data: demande, error: lecture } = await db
    .from("suivi_demandes_clients_librairie")
    .select("nom_livre, statut, date_cloture, quantite_vendue")
    .eq("id", id)
    .maybeSingle();
  if (lecture) { console.error("libererResteDemandeClient :", lecture); return { statut: "erreur", erreur: "generic" }; }
  if (!demande) return { statut: "erreur", erreur: "notFound" };
  if (demande.statut === "annule" || demande.date_cloture !== null) return { statut: "erreur", erreur: "stateChanged" };
  if (Number(demande.quantite_vendue ?? 0) === 0) return { statut: "erreur", erreur: "nothingToRelease" };

  const { data: liberes, error } = await db.rpc("liberer_reste_demande_client_librairie", { p_demande_id: id });
  if (error) {
    if (error.code === "55000") return { statut: "erreur", erreur: "nothingToRelease" };
    if (error.code === "P0002") return { statut: "erreur", erreur: "notFound" };
    if (error.code === "23514") return { statut: "erreur", erreur: "stateChanged" }; // stock modifié entre-temps
    console.error("libererResteDemandeClient :", error);
    return { statut: "erreur", erreur: "generic" };
  }

  rafraichirPages();
  return { statut: "succes", nomLivre: demande.nom_livre ?? "", exemplairesLiberes: liberes ?? 0 };
}

/**
 * Suppression d'une demande Annulée ou Terminée (sans exemplaire encore réservé).
 * Seule la demande est supprimée : achats, ventes, livres et stocks sont conservés.
 */
export async function supprimerDemandeClient(id: number): Promise<ResultatSuppression> {
  await exigerUtilisateur();
  const db = supabaseServer();
  const { data: demande, error: lecture } = await db.from("demandes_clients_librairie").select("nom_livre").eq("id", id).maybeSingle();
  if (lecture) { console.error("supprimerDemandeClient :", lecture); return { statut: "erreur", erreur: "generic" }; }
  if (!demande) return { statut: "erreur", erreur: "notFound" };

  const { error } = await db.rpc("supprimer_demande_client_librairie", { p_demande_id: id });
  if (error) {
    if (error.code === "55000") return { statut: "erreur", erreur: "cannotDelete" };
    if (error.code === "P0002") return { statut: "erreur", erreur: "notFound" };
    console.error("supprimerDemandeClient :", error);
    return { statut: "erreur", erreur: "generic" };
  }

  rafraichirPages();
  return { statut: "succes", nomLivre: demande.nom_livre };
}

/**
 * Demande Terminée : ajoute le livre à « Les livres de commerce » (fiche à stock 0, même
 * nom, type et prix de vente que le livre vendu au client), sauf s'il y existe déjà.
 * Aucun mouvement de stock : la fiche reste modifiable et supprimable.
 */
export async function ajouterAuxLivresCommerce(id: number): Promise<ResultatAjoutCommerce> {
  await exigerUtilisateur();
  const db = supabaseServer();
  const { data: demande, error: lecture } = await db
    .from("suivi_demandes_clients_librairie")
    .select("nom_livre, statut, livre_id")
    .eq("id", id)
    .maybeSingle();
  if (lecture) { console.error("ajouterAuxLivresCommerce :", lecture); return { statut: "erreur", erreur: "generic" }; }
  if (!demande || demande.livre_id === null || demande.nom_livre === null) return { statut: "erreur", erreur: "notFound" };
  if (demande.statut !== "termine") return { statut: "erreur", erreur: "stateChanged" };

  // Déjà dans « Les livres de commerce » (même nom, casse et espaces ignorés) : pas de doublon
  const { data: existant, error: recherche } = await db.rpc("livre_commerce_existant_librairie", { p_nom: demande.nom_livre, p_exclure: demande.livre_id });
  if (recherche) { console.error("ajouterAuxLivresCommerce :", recherche); return { statut: "erreur", erreur: "generic" }; }
  if (existant !== null) return { statut: "erreur", erreur: "alreadyInCommerce" };

  const { data: livre, error: lectureLivre } = await db.from("livres_librairie").select("type, prix_vente").eq("id", demande.livre_id).single();
  if (lectureLivre) { console.error("ajouterAuxLivresCommerce :", lectureLivre); return { statut: "erreur", erreur: "generic" }; }

  const { error } = await db.from("livres_librairie").insert({ nom: demande.nom_livre, type: livre.type, prix_vente: livre.prix_vente, propriete: "achete" });
  if (error) { console.error("ajouterAuxLivresCommerce :", error); return { statut: "erreur", erreur: "generic" }; }

  rafraichirPages();
  return { statut: "succes", nomLivre: demande.nom_livre };
}
