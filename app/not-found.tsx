import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BRAND_NAME } from "@/i18n/brand";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notFound");
  return { title: { absolute: `${t("title")} · ${BRAND_NAME}` } };
}

export default async function NotFound() {
  const t = await getTranslations("notFound");
  return (
    <section className="flex min-h-64 flex-col items-center justify-center gap-3 text-center">
      <p className="text-sm font-semibold text-brand-700">404</p>
      <p className="text-page-muted">{t("message")}</p>
      <Link href="/" className="text-sm font-medium text-brand-700 hover:text-brand-800 hover:underline">
        {t("backHome")}
      </Link>
    </section>
  );
}
