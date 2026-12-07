/**
 * Configuration des langues de l'application.
 * Pour ajouter une langue : l'ajouter ici, créer messages/<code>.json
 * et l'enregistrer dans i18n/request.ts.
 */
export const locales = ["fr", "ar"] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "fr";

/** Cookie qui conserve la langue choisie (navigation et actualisation). */
export const LOCALE_COOKIE = "NEXT_LOCALE";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 an

export const localeDirection: Record<Locale, "ltr" | "rtl"> = {
  fr: "ltr",
  ar: "rtl",
};

/** Noms affichés dans le sélecteur : chaque langue est écrite dans sa propre langue. */
export const localeNames: Record<Locale, { full: string; short: string }> = {
  ar: { full: "العربية", short: "ع" },
  fr: { full: "Français", short: "FR" },
};

/** Ordre d'affichage dans le sélecteur. */
export const localeSwitcherOrder: Locale[] = ["ar", "fr"];

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

/** Langue préférée du navigateur (en-tête Accept-Language), pour une première visite. */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale {
  const preferences = (header ?? "")
    .split(",")
    .map((part) => {
      const [tag, quality] = part.trim().split(";q=");
      return { language: tag.toLowerCase().split("-")[0], q: quality ? Number(quality) : 1 };
    })
    .sort((a, b) => b.q - a.q);
  const match = preferences.find((p) => isLocale(p.language));
  return match ? (match.language as Locale) : defaultLocale;
}
