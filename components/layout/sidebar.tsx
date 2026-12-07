"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { BookOpen, X } from "lucide-react";
import { BRAND_NAME, BRAND_NAME_AR } from "@/i18n/brand";
import { isActive, navigation } from "./navigation";

type SidebarProps = {
  open: boolean;
  onClose: () => void;
};

export function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const t = useTranslations();

  return (
    <aside
      id="sidebar"
      aria-label={t("nav.ariaLabel")}
      className={[
        // start-0 : à gauche en LTR, à droite en RTL
        "fixed inset-y-0 start-0 z-40 flex w-72 flex-col border-e border-sidebar-border bg-sidebar text-sidebar-fg",
        "transition-transform duration-200 ease-out lg:w-64 lg:translate-x-0 lg:rtl:translate-x-0",
        open ? "translate-x-0 shadow-2xl lg:shadow-none" : "-translate-x-full rtl:translate-x-full",
      ].join(" ")}
    >
      {/* Marque (nom propre, non traduit) */}
      <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-sidebar-border px-5">
        <Link href="/" onClick={onClose} className="flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-accent">
          <span className="flex size-9 items-center justify-center rounded-lg bg-brand-logo text-white">
            <BookOpen className="size-5" aria-hidden="true" />
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-semibold tracking-wide" dir="ltr">{BRAND_NAME}</span>
            <span className="block text-start text-xs text-sidebar-subtle" lang="ar">{BRAND_NAME_AR}</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-2 text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-fg lg:hidden"
          aria-label={t("header.closeMenu")}
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>

      {/* Rubriques */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {navigation.map(({ key, href, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  onClick={onClose}
                  aria-current={active ? "page" : undefined}
                  className={[
                    "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium",
                    "transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent",
                    active ? "bg-sidebar-active text-sidebar-fg" : "text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-fg",
                  ].join(" ")}
                >
                  {active && (
                    <span className="absolute inset-y-2 start-0 w-1 rounded-e-full bg-accent" aria-hidden="true" />
                  )}
                  <Icon
                    className={[
                      "size-5 shrink-0 transition-colors",
                      active ? "text-sidebar-fg" : "text-sidebar-muted group-hover:text-sidebar-fg",
                    ].join(" ")}
                    aria-hidden="true"
                  />
                  <span className="truncate">{t(`nav.${key}`)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
