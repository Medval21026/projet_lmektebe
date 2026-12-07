"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { X } from "lucide-react";
import { LogoDarAlTayseer } from "./logo";
import { BRAND_NAME, BRAND_NAME_AR } from "@/i18n/brand";
import { isActive, isCurrent, navigation } from "./navigation";

type SidebarProps = {
  open: boolean;
  onClose: () => void;
};

export function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const t = useTranslations();
  const arabe = useLocale() === "ar";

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
      {/* Marque : nom de la maison (doré du logo) et « للنشر والتوزيع » / « Édition et distribution » */}
      <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-sidebar-border px-5">
        <Link href="/" onClick={onClose} className="flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-accent">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white p-1" data-logo-sidebar>
            <LogoDarAlTayseer className="size-full" />
          </span>
          <span className="leading-tight">
            <span className="block text-base font-bold text-brand-gold" dir={arabe ? "rtl" : "ltr"} lang={arabe ? "ar" : "en"} data-nom-marque>{arabe ? BRAND_NAME_AR : BRAND_NAME}</span>
            <span className="block text-start text-xs text-sidebar-subtle" data-slogan-marque>{t("brand.tagline")}</span>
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
          {navigation.map((item) => {
            const { key, href, icon: Icon, children } = item;
            const courant = isCurrent(pathname, item); // la page affichée est cette rubrique
            const dansRubrique = isActive(pathname, href); // ou l'une de ses sous-rubriques
            return (
              <li key={href}>
                <Link
                  href={href}
                  onClick={onClose}
                  aria-current={courant ? "page" : undefined}
                  className={[
                    "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium",
                    "transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent",
                    courant
                      ? "bg-sidebar-active text-sidebar-fg"
                      : dansRubrique
                        ? "text-sidebar-fg hover:bg-sidebar-hover"
                        : "text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-fg",
                  ].join(" ")}
                >
                  {courant && (
                    <span className="absolute inset-y-2 start-0 w-1 rounded-e-full bg-brand-gold" aria-hidden="true" />
                  )}
                  <Icon
                    className={[
                      "size-5 shrink-0 transition-colors",
                      dansRubrique ? "text-sidebar-fg" : "text-sidebar-muted group-hover:text-sidebar-fg",
                    ].join(" ")}
                    aria-hidden="true"
                  />
                  <span className="truncate">{t(`nav.${key}`)}</span>
                </Link>

                {children && (
                  <ul className="relative mt-1 space-y-1 ps-6">
                    {/* filet vertical reliant les sous-rubriques à leur rubrique */}
                    <span className="absolute inset-y-1 start-5 w-px bg-sidebar-border" aria-hidden="true" />
                    {children.map((enfant) => {
                      const actif = isActive(pathname, enfant.href);
                      const IconEnfant = enfant.icon;
                      return (
                        <li key={enfant.href}>
                          <Link
                            href={enfant.href}
                            onClick={onClose}
                            aria-current={actif ? "page" : undefined}
                            className={[
                              "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium",
                              "transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent",
                              actif ? "bg-sidebar-active text-sidebar-fg" : "text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-fg",
                            ].join(" ")}
                          >
                            {actif && (
                              <span className="absolute inset-y-2 start-0 w-1 rounded-e-full bg-brand-gold" aria-hidden="true" />
                            )}
                            <IconEnfant
                              className={["size-4 shrink-0 transition-colors", actif ? "text-sidebar-fg" : "text-sidebar-muted group-hover:text-sidebar-fg"].join(" ")}
                              aria-hidden="true"
                            />
                            <span className="truncate">{t(`nav.${enfant.key}`)}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
