/*
 * Recherche d'un livre par son nom (fonctions pures, client et serveur).
 * Tolérante : casse, accents latins, tashkil, tatweel et variantes
 * courantes des lettres arabes (أ إ آ ٱ → ا, ى → ي, ة → ه) sont ignorés.
 */

/** Longueur maximale d'une recherche (au-delà, le texte est tronqué). */
export const RECHERCHE_LONGUEUR_MAX = 100;

export function normaliserRecherche(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/\p{M}/gu, "") // accents latins et tashkil (signes diacritiques combinants)
    .replace(/ـ/g, "") // tatweel
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Vrai si le nom contient la recherche (une recherche vide accepte tout). */
export function nomCorrespond(nom: string, rechercheNormalisee: string): boolean {
  return rechercheNormalisee === "" || normaliserRecherche(nom).includes(rechercheNormalisee);
}
