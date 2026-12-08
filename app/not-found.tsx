import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Compass, Home } from "lucide-react";
import { BRAND_NAME } from "@/i18n/brand";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notFound");
  return { title: { absolute: `${t("title")} · ${BRAND_NAME}` } };
}

export default async function NotFound() {
  const t = await getTranslations("notFound");
  return (
    <section className="card mx-auto mt-6 max-w-lg">
      <div className="card-body flex flex-col items-center gap-3 px-6 py-14 text-center">
        <span className="flex size-16 items-center justify-center rounded-2xl bg-[#e8f1eb] text-[#1b5e3b]"><Compass className="size-8" aria-hidden="true" /></span>
        <p className="m-0 text-4xl font-bold text-page-fg">404</p>
        <h1 className="m-0 text-lg font-bold text-page-fg">{t("title")}</h1>
        <p className="m-0 text-page-muted">{t("message")}</p>
        <Link href="/" className="btn btn-primary mt-2 inline-flex items-center gap-2 no-underline">
          <Home className="size-4" aria-hidden="true" />{t("backHome")}
        </Link>
      </div>
    </section>
  );
}
