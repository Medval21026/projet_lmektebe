import { getLocale, getTranslations } from "next-intl/server";
import { LogoDarAlTayseer } from "@/components/layout/logo";
import { PagePlaceholder, sectionMetadata } from "@/components/layout/page-placeholder";
import { BRAND_FULL_NAME_AR, BRAND_NAME } from "@/i18n/brand";

export const generateMetadata = () => sectionMetadata("dashboard");

/** Page d'accueil : bandeau de la maison (logo, nom complet), puis le tableau de bord. */
export default async function DashboardPage() {
  const t = await getTranslations("brand");
  const arabe = (await getLocale()) === "ar";
  return (
    <div className="space-y-6">
      <section className="card overflow-hidden" aria-labelledby="marque-titre" data-accueil-marque>
        {/* Liseré aux couleurs du logo : vert puis doré */}
        <div className="h-1.5 bg-brand-logo" aria-hidden="true" />
        <div className="h-0.5 bg-brand-gold" aria-hidden="true" />
        <div className="card-body flex flex-col items-center gap-4 p-6 text-center sm:flex-row sm:gap-6 sm:text-start">
          <LogoDarAlTayseer className="size-24 shrink-0 sm:size-28" titre={BRAND_FULL_NAME_AR} />
          <div className="min-w-0">
            <h2 id="marque-titre" className="m-0 text-2xl font-bold text-brand-logo sm:text-3xl"><bdi lang="ar">{BRAND_FULL_NAME_AR}</bdi></h2>
            {!arabe && <p className="m-0 mt-1 text-lg font-semibold text-page-fg" lang="en" dir="ltr">{BRAND_NAME}</p>}
            <p className="m-0 mt-1 text-sm text-page-muted">{t("welcome")}</p>
          </div>
        </div>
      </section>
      <PagePlaceholder section="dashboard" />
    </div>
  );
}
