import type { Database } from "@/lib/supabase/database.types";

export type TypeLivre = Database["public"]["Enums"]["type_livre"];
export const TYPES_LIVRE: readonly TypeLivre[] = ["petit", "moyen", "grand"];

/** Catégorie d'un espace (chaque espace a sa propre table de catégories). */
export type Categorie = { id: number; nomAr: string | null; nomFr: string | null };

/** Livre tel qu'affiché dans l'interface (données prêtes pour le client). */
export type Livre = {
  id: number;
  nom: string;
  categorie: Categorie;
  type: TypeLivre;
  prixVente: number;
  imageUrl: string | null;
  stock: number;
};

export type StatistiquesEspace = {
  nombreLivres: number;
  nombreAchats: number;
};

/** Clés de messages d'erreur (traduites dans messages/*.json, librairie.errors.*). */
export type CleErreur =
  | "nameRequired"
  | "categoryRequired"
  | "categoryNamesRequired"
  | "typeInvalid"
  | "priceInvalid"
  | "imageType"
  | "imageSize"
  | "quantityInvalid"
  | "stockChanged"
  | "bookInUse"
  | "notFound"
  | "generic";

export type ChampFormulaire = "nom" | "categorie" | "type" | "prixVente" | "image";

/** Résultat d'une Server Action de formulaire. */
export type EtatAction =
  | { statut: "inactif" }
  | { statut: "succes"; nom: string; jeton: number }
  | { statut: "erreur"; erreur?: CleErreur; champs?: Partial<Record<ChampFormulaire, CleErreur>>; jeton: number };

export const ETAT_INITIAL: EtatAction = { statut: "inactif" };

/** Résultat d'un ajustement de quantité (stock) d'un livre. */
export type ResultatQuantite =
  | { statut: "succes"; nom: string; quantite: number; modifiee: boolean }
  | { statut: "erreur"; erreur: CleErreur; quantiteActuelle?: number };

/** Quantité maximale saisissable pour un livre (évite les fautes de frappe énormes). */
export const QUANTITE_MAX = 1_000_000;

export const IMAGE_TYPES_ACCEPTES = ["image/jpeg", "image/png", "image/webp"] as const;
export const IMAGE_TAILLE_MAX = 10 * 1024 * 1024; // 10 Mo, comme le bucket
