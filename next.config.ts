import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Le plugin charge la configuration des traductions depuis ./i18n/request.ts
const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  // Les anciennes pages par catégorie n'existent plus (classement par type uniquement)
  async redirects() {
    return [
      { source: "/librairie/livres/:categorieId", destination: "/librairie/livres", permanent: false },
      // Rubriques déplacées : « Bibliothèques » et « Rapports » sont des rubriques principales
      { source: "/bibliotheques-autres/:chemin*", destination: "/bibliotheques/:chemin*", permanent: false },
      { source: "/librairie/rapports/:chemin*", destination: "/rapports/:chemin*", permanent: false },
    ];
  },
  // Service worker de la PWA : toujours relu (mises à jour immédiates), servi comme JavaScript
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  experimental: {
    // Images de couverture jusqu’à 10 Mo (+ champs du formulaire)
    serverActions: { bodySizeLimit: "11mb" },
  },
  sassOptions: {
    // Bootstrap 5.3 utilise encore @import : on masque ses avertissements de dépréciation
    quietDeps: true,
    // Les imports relatifs internes de Bootstrap (ex. "variables-dark") sont résolus ici
    loadPaths: ["node_modules/bootstrap/scss"],
    includePaths: ["node_modules/bootstrap/scss"],
    silenceDeprecations: ["import", "global-builtin", "color-functions", "legacy-js-api"],
  },
};

export default withNextIntl(nextConfig);
