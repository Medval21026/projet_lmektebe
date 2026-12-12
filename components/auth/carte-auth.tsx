import type { ReactNode } from "react";
import { getLocale } from "next-intl/server";
import { BRAND_NAME, BRAND_NAME_AR } from "@/i18n/brand";
import { LogoDarAlTayseer } from "@/components/layout/logo";
import { LanguageSwitcher } from "@/components/layout/language-switcher";

/** Mise en page des la page de connexion : carte centrée, logo, choix de la langue. */
export async function CarteAuth({ titre, description, children }: { titre: string; description: string; children: ReactNode }) {
  const marque = (await getLocale()) === "ar" ? BRAND_NAME_AR : BRAND_NAME;
  return (
    <div className="flex min-h-dvh flex-col bg-page" data-page-auth>
      <div className="flex justify-end p-4 sm:p-6"><LanguageSwitcher /></div>
      <main className="flex flex-1 items-start justify-center px-4 pb-12 sm:items-center">
        <div className="w-full max-w-md">
          <div className="mb-6 flex flex-col items-center gap-3 text-center">
            <span className="flex size-16 items-center justify-center rounded-2xl bg-white p-1.5 shadow-sm ring-2 ring-brand-gold/70">
              <LogoDarAlTayseer className="size-full" />
            </span>
            <p className="m-0 text-lg font-bold text-page-fg" data-marque-auth>{marque}</p>
          </div>
          <section className="rounded-2xl border border-card-border bg-card p-5 shadow-sm sm:p-7" aria-labelledby="titre-auth">
            <h1 id="titre-auth" className="m-0 text-2xl font-bold text-page-fg">{titre}</h1>
            <p className="m-0 mt-1.5 mb-5 text-sm leading-6 text-page-muted">{description}</p>
            {children}
          </section>
        </div>
      </main>
    </div>
  );
}
