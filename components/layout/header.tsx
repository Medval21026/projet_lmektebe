"use client";

import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Menu } from "lucide-react";
import { BRAND_NAME, BRAND_NAME_AR } from "@/i18n/brand";
import { LanguageSwitcher } from "./language-switcher";
import { getCurrentItem } from "./navigation";

type HeaderProps = {
  sidebarOpen: boolean;
  onOpenSidebar: () => void;
};

export function Header({ sidebarOpen, onOpenSidebar }: HeaderProps) {
  const pathname = usePathname();
  const t = useTranslations();
  const current = getCurrentItem(pathname);
  const marque = useLocale() === "ar" ? BRAND_NAME_AR : BRAND_NAME;

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b border-header-border bg-header px-4 text-header-fg sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onOpenSidebar}
        className="-ms-2 rounded-md p-2 text-header-muted transition-colors hover:bg-header-hover hover:text-header-fg lg:hidden"
        aria-label={t("header.openMenu")}
        aria-controls="sidebar"
        aria-expanded={sidebarOpen}
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>

      <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
        <span className="hidden font-semibold text-header-muted sm:inline" data-marque-entete>{marque}</span>
        <span className="hidden text-header-muted sm:inline" aria-hidden="true">/</span>
        <h1 className="truncate text-lg font-bold">{current ? t(`nav.${current.key}`) : marque}</h1>
      </div>

      <LanguageSwitcher />
      {/* Zone profil : à ajouter lorsque l'authentification Supabase sera branchée. */}
    </header>
  );
}
