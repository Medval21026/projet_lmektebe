import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { AppShell } from "@/components/layout/app-shell";
import { ApplicationInstallable } from "@/components/pwa/application-installable";
import { BRAND_NAME } from "@/i18n/brand";
import { localeDirection } from "@/i18n/config";
import { utilisateurCourant } from "@/lib/supabase/auth";
import "./globals.css";
import "@/styles/bootstrap.scss";

// Police de l'identité visuelle : arabe et latin dans la même famille (IBM Plex Sans Arabic)
const police = IBM_Plex_Sans_Arabic({
  weight: ["400", "500", "600", "700"],
  subsets: ["arabic", "latin"],
  display: "swap",
  variable: "--font-plex",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata");
  return {
    title: BRAND_NAME,
    description: t("description", { brand: BRAND_NAME }),
    // Application installable (PWA) : manifeste servi par app/manifest.ts
    applicationName: "DAR AL-TAYSIR",
    appleWebApp: { capable: true, title: "DAR TAYSIR", statusBarStyle: "black-translucent" },
    formatDetection: { telephone: false },
  };
}

// Couleur de la barre du navigateur / de l'application installée : vert de la barre latérale
export const viewport: Viewport = {
  themeColor: "#0f2a20",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  const utilisateur = await utilisateurCourant();

  // lang et dir sont fixés côté serveur : bonne direction dès le premier affichage.
  return (
    <html lang={locale} dir={localeDirection[locale]} className={police.variable}>
      <body>
        <NextIntlClientProvider>
          <AppShell email={utilisateur?.email ?? null}>{children}</AppShell>
          <ApplicationInstallable />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
