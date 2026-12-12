"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ChevronRight, Menu } from "lucide-react";
import { BRAND_NAME, BRAND_NAME_AR } from "@/i18n/brand";
import { LanguageSwitcher } from "./language-switcher";
import { MenuCompte } from "./menu-compte";
import { getCurrentItem, getParent } from "./navigation";
import { useFilAriane } from "./fil-ariane";

type HeaderProps = {
  sidebarOpen: boolean;
  onOpenSidebar: () => void;
  email: string | null;
};

/**
 * En-tête blanc : fil d'Ariane « Dar Al-Tayseer › rubrique », langue au bout.
 * Le titre de la page est dans le contenu (composant PageHeader).
 */
export function Header({ sidebarOpen, onOpenSidebar, email }: HeaderProps) {
  const pathname = usePathname();
  const t = useTranslations();
  const sousRubrique = getCurrentItem(pathname);
  const parent = sousRubrique && getParent(sousRubrique);
  // Sous-rubrique (ex. Livres) : « Ma librairie › Livres »
  const current = parent ?? sousRubrique;
  const marque = useLocale() === "ar" ? BRAND_NAME_AR : BRAND_NAME;
  const dernier = useFilAriane() ?? (parent && sousRubrique ? t(`nav.${sousRubrique.key}`) : null);

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b border-header-border bg-header px-4 text-header-fg sm:px-6 lg:h-[4.5rem] lg:px-10">
      <button
        type="button"
        onClick={onOpenSidebar}
        className="-ms-2 rounded-lg p-2 text-header-muted transition-colors hover:bg-header-hover hover:text-header-fg lg:hidden"
        aria-label={t("header.openMenu")}
        aria-controls="sidebar"
        aria-expanded={sidebarOpen}
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>

      <nav aria-label={t("header.breadcrumb")} className="min-w-0 flex-1">
        <ol className="m-0 flex min-w-0 list-none items-center gap-2 p-0 text-sm">
          <li className="hidden shrink-0 sm:block">
            <Link href="/" className="text-header-muted no-underline hover:text-header-fg" data-marque-entete>{marque}</Link>
          </li>
          {!current && dernier && (
            // Page hors menu (ex. Mon compte) : « marque › page »
            <>
              <li className="hidden sm:block" aria-hidden="true"><ChevronRight className="size-4 text-header-muted rtl:rotate-180" /></li>
              <li className="min-w-0 truncate text-base font-bold" aria-current="page" data-fil-dernier><bdi>{dernier}</bdi></li>
            </>
          )}
          {current && (
            <>
              <li className="hidden sm:block" aria-hidden="true"><ChevronRight className="size-4 text-header-muted rtl:rotate-180" /></li>
              {dernier ? (
                <>
                  <li className="hidden shrink-0 sm:block">
                    <Link href={current.href} className="text-header-muted no-underline hover:text-header-fg" data-rubrique-entete>{t(`nav.${current.key}`)}</Link>
                  </li>
                  <li className="hidden sm:block" aria-hidden="true"><ChevronRight className="size-4 text-header-muted rtl:rotate-180" /></li>
                  <li className="min-w-0 truncate text-base font-bold" aria-current="page" data-fil-dernier><bdi>{dernier}</bdi></li>
                </>
              ) : (
                <li className="min-w-0 truncate text-base font-bold" aria-current="page" data-rubrique-entete>{t(`nav.${current.key}`)}</li>
              )}
            </>
          )}
        </ol>
      </nav>

      <LanguageSwitcher />
      {email && <MenuCompte email={email} />}
    </header>
  );
}
