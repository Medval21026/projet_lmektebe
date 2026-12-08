import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BRAND_NAME } from "@/i18n/brand";
import { Hourglass } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { EtatVide } from "@/components/ui/etat-vide";
import { navigation, type SectionKey } from "./navigation";

/** Titre d'onglet traduit d'une rubrique : « <Rubrique> · Dar Al-Tayseer ». */
export async function sectionMetadata(section: SectionKey): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: { absolute: `${t(section)} · ${BRAND_NAME}` } };
}

/** Rubrique pas encore développée : en-tête de page et bloc « Contenu à venir ». */
export async function PagePlaceholder({ section }: { section: SectionKey }) {
  const t = await getTranslations();
  const item = navigation.find((i) => i.key === section);
  return (
    <section className="space-y-6">
      <PageHeader titre={t(`nav.${section}`)} description={t(`pages.${section}`)} />
      <EtatVide icone={item?.icon ?? Hourglass} message={t("common.comingSoon")} detail={t("common.comingSoonDetail")} data-a-venir />
    </section>
  );
}
