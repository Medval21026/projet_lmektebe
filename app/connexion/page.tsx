import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BRAND_NAME } from "@/i18n/brand";
import { CarteAuth } from "@/components/auth/carte-auth";
import { FormulaireConnexion } from "@/components/auth/formulaires-acces";
import { cheminRetourSur } from "@/lib/supabase/auth";

type Props = { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: { absolute: `${t("loginTitle")} · ${BRAND_NAME}` } };
}

export default async function ConnexionPage({ searchParams }: Props) {
  const p = await searchParams;
  const t = await getTranslations("auth");
  const information = p.compte === "supprime" ? "accountDeleted" : null;
  return (
    <CarteAuth titre={t("loginTitle")} description={t("loginSubtitle")}>
      <FormulaireConnexion suivant={cheminRetourSur(p.suivant)} information={information} />
    </CarteAuth>
  );
}
