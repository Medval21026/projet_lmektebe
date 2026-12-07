"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Menu } from "lucide-react";
import { BRAND_NAME } from "@/i18n/brand";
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

  return (
    <header className="shell-surface sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b border-shell-border px-4 text-shell-fg sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onOpenSidebar}
        className="-ms-2 rounded-md p-2 text-shell-muted transition-colors hover:bg-shell-hover hover:text-shell-fg lg:hidden"
        aria-label={t("header.openMenu")}
        aria-controls="sidebar"
        aria-expanded={sidebarOpen}
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>

      <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
        <span className="hidden font-semibold tracking-wide text-shell-subtle sm:inline" dir="ltr">{BRAND_NAME}</span>
        <span className="hidden text-shell-subtle sm:inline" aria-hidden="true">/</span>
        <h1 className="truncate text-base font-semibold">{current ? t(`nav.${current.key}`) : BRAND_NAME}</h1>
      </div>

      <LanguageSwitcher />
      {/* Zone profil : à ajouter lorsque l'authentification Supabase sera branchée. */}
    </header>
  );
}
