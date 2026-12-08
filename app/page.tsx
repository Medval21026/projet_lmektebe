import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronRight } from "lucide-react";
import { LogoDarAlTayseer } from "@/components/layout/logo";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { groupesNavigation } from "@/components/layout/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { BRAND_FULL_NAME_AR, BRAND_NAME } from "@/i18n/brand";

export const generateMetadata = () => sectionMetadata("dashboard");

const TEINTES = ["bg-[#e8f1eb] text-[#1b5e3b]", "bg-[#fbf1dc] text-[#9a6a00]", "bg-[#e7eef9] text-[#2b5fb4]", "bg-[#fbe9e7] text-[#b23b31]", "bg-[#f0ebfa] text-[#5b3fa8]"];

/** Tableau de bord : la maison d'édition, puis un accès direct à chaque rubrique. */
export default async function DashboardPage() {
  const t = await getTranslations();
  const arabe = (await getLocale()) === "ar";
  const rubriques = groupesNavigation.flatMap((g) => g.items.map((item) => ({ ...item, groupe: g.key }))).filter((i) => i.key !== "dashboard");

  return (
    <div className="space-y-7">
      <PageHeader titre={t("nav.dashboard")} description={t("pages.dashboard")} />

      {/* Maison d'édition : bandeau vert sombre aux couleurs de la sidebar, liseré doré */}
      <section className="overflow-hidden rounded-2xl bg-sidebar text-white shadow-sm" aria-labelledby="marque-titre" data-accueil-marque>
        <div className="flex flex-col items-center gap-5 p-6 text-center sm:flex-row sm:gap-7 sm:p-8 sm:text-start">
          <span className="flex size-24 shrink-0 items-center justify-center rounded-3xl bg-white p-2 ring-4 ring-brand-gold/60 sm:size-28">
            <LogoDarAlTayseer className="size-full" titre={BRAND_FULL_NAME_AR} />
          </span>
          <div className="min-w-0">
            <h2 id="marque-titre" className="m-0 text-2xl font-bold text-white sm:text-3xl"><bdi lang="ar">{BRAND_FULL_NAME_AR}</bdi></h2>
            {!arabe && <p className="m-0 mt-1 text-lg font-semibold text-brand-gold" lang="en" dir="ltr">{BRAND_NAME}</p>}
            <p className="m-0 mt-2 text-sm text-sidebar-muted">{t("brand.welcome")}</p>
          </div>
        </div>
        <div className="h-1 bg-brand-gold" aria-hidden="true" />
      </section>

      {/* Accès aux rubriques */}
      <section aria-labelledby="rubriques-titre" className="space-y-3">
        <h2 id="rubriques-titre" className="m-0 text-lg font-bold text-page-fg">{t("dashboard.sections")}</h2>
        <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 xl:grid-cols-4" data-raccourcis>
          {rubriques.map((r, i) => {
            const Icone = r.icon;
            return (
              <li key={r.href}>
                <Link href={r.href} className="card group flex h-full flex-col gap-3 p-5 text-page-fg no-underline transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-accent" data-raccourci={r.key}>
                  <div className="flex items-center justify-between gap-3">
                    <span className={`flex size-11 items-center justify-center rounded-xl ${TEINTES[i % TEINTES.length]}`}><Icone className="size-5" aria-hidden="true" /></span>
                    <ChevronRight className="size-4 text-page-subtle transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="m-0 text-base font-bold">{t(`nav.${r.key}`)}</p>
                    <p className="m-0 mt-1 text-sm leading-6 text-page-muted">{t(`pages.${r.key}`)}</p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
