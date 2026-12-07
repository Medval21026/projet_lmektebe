import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { isLocale, LOCALE_COOKIE, localeFromAcceptLanguage, type Locale } from "./config";
import fr from "@/messages/fr.json";
import ar from "@/messages/ar.json";

// Le typage fait échouer la compilation si une clé française manque en arabe.
const messages: Record<Locale, typeof fr> = { fr, ar };

/**
 * Langue de la requête : cookie choisi par l'utilisateur,
 * sinon langue du navigateur, sinon langue par défaut.
 */
export default getRequestConfig(async () => {
  const cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale: Locale = isLocale(cookieLocale)
    ? cookieLocale
    : localeFromAcceptLanguage((await headers()).get("accept-language"));

  // Fuseau de l'activité (Mauritanie) : dates identiques côté serveur et navigateur
  return { locale, messages: messages[locale], timeZone: "Africa/Nouakchott" };
});
