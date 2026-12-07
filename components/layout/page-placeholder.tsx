import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BRAND_NAME } from "@/i18n/brand";
import type { SectionKey } from "./navigation";

/** Titre d'onglet traduit d'une rubrique : « <Rubrique> · DAR AL-TAYSIR ». */
export async function sectionMetadata(section: SectionKey): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: { absolute: `${t(section)} · ${BRAND_NAME}` } };
}

/** Contenu provisoire d'une rubrique, en attendant ses fonctionnalités. */
export async function PagePlaceholder({ section }: { section: SectionKey }) {
  const t = await getTranslations();
  return (
    <section className="space-y-6">
      <p className="max-w-2xl text-sm leading-6 text-stone-600">{t(`pages.${section}`)}</p>
      <div className="flex min-h-64 items-center justify-center rounded-xl border border-dashed border-stone-300 bg-white text-sm text-stone-400">
        {t("common.comingSoon")}
      </div>
    </section>
  );
}
