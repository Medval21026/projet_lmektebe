import type { Database } from "@/lib/supabase/database.types";
import { etatStockSelon, type EtatStockSeuils, type SeuilsStock } from "./seuils-types";

export type TypeLivre = Database["public"]["Enums"]["type_livre"];
export const TYPES_LIVRE: readonly TypeLivre[] = ["petit", "moyen", "grand"];

/** Propriété d'un livre de « Ma librairie » : Mes livres / Les livres de commerce (facultative). */
export type ProprieteLivre = "personnel" | "achete";
export const PROPRIETES_LIVRE: readonly ProprieteLivre[] = ["personnel", "achete"];
export const estPropriete = (v: unknown): v is ProprieteLivre => (PROPRIETES_LIVRE as readonly unknown[]).includes(v);

/** Livre tel qu'affiché dans l'interface (données prêtes pour le client). */
export type Livre = {
  id: number;
  nom: string;
  /** Type de livre (petit / moyen / grand) : seul classement d'un livre */
  type: TypeLivre;
  /** Édition (الطبعة), texte libre facultatif */
  edition: string | null;
  /** Propriété (Ma librairie uniquement) ; null = non précisée */
  propriete?: ProprieteLivre | null;
  prixVente: number;
  imageUrl: string | null;
  stock: number;
  /** Créé par « Ajouter plusieurs livres » : supprimable avec son achat tant qu'il n'est pas vendu */
  ajoutGroupe?: boolean;
};

/** Ventes cumulées d'un livre (lignes de vente de son espace). */
export type VentesLivre = { exemplaires: number; montant: number };

/** Chiffres d'un ensemble de livres (un espace entier ou une catégorie). */
export type StatistiquesLivres = {
  nombreLivres: number;
  exemplaires: number;
  valeurStock: number;
  enRupture: number;
  exemplairesVendus: number;
  chiffreAffaires: number;
};

/** Tableau de bord de l'espace : chiffres des livres + opérations. */
export type StatistiquesEspace = StatistiquesLivres & {
  nombreAchats: number;
  nombreVentes: number;
};

/**
 * État du stock d'un livre (Entrepôt, Ma librairie, Bibliothèques partenaires) selon les
 * seuils PROPRES à cet espace (chaque bibliothèque partenaire a les siens) : badges des cartes, filtres et tableaux de bord
 * utilisent la même règle.
 */
export const etatStockLivre = (livre: Pick<Livre, "stock">, seuils: SeuilsStock): EtatStockSeuils => etatStockSelon(livre.stock, seuils);

/** Filtre d'état du stock : rupture ou stock faible (seuils de l'espace). */
export const ETATS_STOCK = ["rupture", "faible"] as const;
export type EtatStock = (typeof ETATS_STOCK)[number];
export const estEtatStock = (v: unknown): v is EtatStock => (ETATS_STOCK as readonly unknown[]).includes(v);
export const aEtatStock = (livre: Pick<Livre, "stock">, etat: EtatStock, seuils: SeuilsStock) => etatStockLivre(livre, seuils) === etat;

/** Clés de messages d'erreur (traduites dans messages/*.json, librairie.errors.*). */
export type CleErreur =
  | "nameRequired"
  | "typeInvalid"
  | "editionTooLong"
  | "ownershipInvalid"
  | "priceInvalid"
  | "imageType"
  | "imageSize"
  | "quantityInvalid"
  | "saleQuantityInvalid"
  | "salePriceInvalid"
  | "stockInsufficient"
  | "stockChanged"
  | "bookInUse"
  | "bookSold"
  | "depositQuantityInvalid"
  | "dateInvalid"
  | "notFound"
  | "databaseOutdated"
  | "warehouseStockInsufficient"
  | "generic";

export type ChampFormulaire = "nom" | "type" | "edition" | "propriete" | "prixVente" | "image" | "quantiteDepot" | "dateDepot";

/** Longueur maximale de l'édition (même limite que la contrainte SQL). */
export const EDITION_LONGUEUR_MAX = 200;

/** Résultat d'une Server Action de formulaire. */
export type EtatAction =
  | { statut: "inactif" }
  | { statut: "succes"; nom: string; jeton: number }
  | { statut: "erreur"; erreur?: CleErreur; champs?: Partial<Record<ChampFormulaire, CleErreur>>; jeton: number };

export const ETAT_INITIAL: EtatAction = { statut: "inactif" };

/** Résultat d'un ajustement de quantité (stock) d'un livre. */
export type ResultatQuantite =
  | { statut: "succes"; nom: string; quantite: number; modifiee: boolean }
  | { statut: "erreur"; erreur: CleErreur; quantiteActuelle?: number; disponible?: number };

/** Résultat d'une vente d'un livre (une ligne, prix unitaire libre, figé sur la ligne). */
export type ResultatVente =
  | {
      statut: "succes"; nom: string; quantite: number; prixUnitaire: number; total: number; stockRestant: number;
      /** Bibliothèques des autres : taux figé sur la vente, commission et part de la bibliothèque */
      commission?: { taux: number; montant: number; bibliotheque: number };
    }
  | { statut: "erreur"; erreur: CleErreur; stockActuel?: number };

/** Quantité maximale saisissable pour un livre (évite les fautes de frappe énormes). */
export const QUANTITE_MAX = 1_000_000;

export const IMAGE_TYPES_ACCEPTES = ["image/jpeg", "image/png", "image/webp"] as const;
export const IMAGE_TAILLE_MAX = 10 * 1024 * 1024; // 10 Mo, comme le bucket
