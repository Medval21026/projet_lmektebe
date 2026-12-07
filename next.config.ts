import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Le plugin charge la configuration des traductions depuis ./i18n/request.ts
const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {};

export default withNextIntl(nextConfig);
