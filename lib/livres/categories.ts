import type { Locale } from "@/i18n/config";
import type { Categorie } from "./types";

/*
 * Fonctions pures sur les catégories, utilisables côté client et serveur.
 */

/** Nom dans la langue affichée, ou dans l'autre langue s'il manque. */
export function nomCategorie(categorie: Pick<Categorie, "nomAr" | "nomFr">, locale: Locale): string {
  const [principal, secours] = locale === "ar" ? [categorie.nomAr, categorie.nomFr] : [categorie.nomFr, categorie.nomAr];
  return principal ?? secours ?? "";
}

/** Même normalisation que la base : espaces en début/fin retirés, espaces multiples réduits. */
export function normaliserNom(nom: string): string {
  return nom.trim().replace(/\s+/g, " ");
}

/**
 * Clé de comparaison, plus tolérante que la base (pour la recherche et la
 * détection des doublons) : casse ignorée, accents français retirés,
 * voyelles courtes arabes (tashkil) retirées, formes de alif unifiées.
 */
export function cleRecherche(texte: string): string {
  return normaliserNom(texte)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // accents latins
    .replace(/[ً-ٰٟـ]/g, "") // tashkil, alif suscrit, tatweel
    .replace(/[أإآٱ]/g, "ا");
}

/** Catégorie dont l'un des noms correspond exactement (au sens de cleRecherche). */
export function trouverCategorie(categories: Categorie[], ...noms: (string | null | undefined)[]): Categorie | undefined {
  const cles = noms.filter((n): n is string => !!n && !!normaliserNom(n)).map(cleRecherche);
  return categories.find((c) => [c.nomAr, c.nomFr].some((n) => n && cles.includes(cleRecherche(n))));
}
