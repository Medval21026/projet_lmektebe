import type { Locale } from "./i18n/config";
import type messages from "./messages/fr.json";

// Clés de traduction typées : une clé inexistante est une erreur TypeScript.
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof messages;
  }
}
