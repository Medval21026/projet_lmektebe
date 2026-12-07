import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Le plugin charge la configuration des traductions depuis ./i18n/request.ts
const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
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
