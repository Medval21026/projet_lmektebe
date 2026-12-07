import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { AppShell } from "@/components/layout/app-shell";
import { BRAND_NAME } from "@/i18n/brand";
import { localeDirection } from "@/i18n/config";
import "./globals.css";
import "@/styles/bootstrap.scss";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata");
  return {
    title: BRAND_NAME,
    description: t("description", { brand: BRAND_NAME }),
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();

  // lang et dir sont fixés côté serveur : bonne direction dès le premier affichage.
  return (
    <html lang={locale} dir={localeDirection[locale]}>
      <body>
        <NextIntlClientProvider>
          <AppShell>{children}</AppShell>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
