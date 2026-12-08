"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { X } from "lucide-react";
import { LogoDarAlTayseer } from "./logo";
import { BRAND_NAME, BRAND_NAME_AR } from "@/i18n/brand";
import { groupesNavigation, isCurrent } from "./navigation";

type SidebarProps = {
  open: boolean;
  onClose: () => void;
};

/**
 * Menu latéral (identité visuelle de référence) : marque en haut, rubriques à
 * plat réparties en groupes titrés ; la rubrique courante est surlignée avec
 * un liseré et une icône dorés.
 */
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
        "fixed inset-y-0 start-0 z-40 flex w-72 flex-col bg-sidebar text-sidebar-fg",
        "transition-transform duration-200 ease-out lg:w-72 lg:translate-x-0 lg:rtl:translate-x-0",
        open ? "translate-x-0 shadow-2xl lg:shadow-none" : "-translate-x-full rtl:translate-x-full",
      ].join(" ")}
    >
      {/* Marque : logo, nom de la maison et « للنشر والتوزيع » / « Édition et distribution » */}
      <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-5 pt-6">
        <Link href="/" onClick={onClose} className="flex min-w-0 items-center gap-3 rounded-xl no-underline focus-visible:outline-2 focus-visible:outline-accent">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white p-1 shadow-sm ring-2 ring-brand-gold/70" data-logo-sidebar>
            <LogoDarAlTayseer className="size-full" />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-lg font-bold text-white" dir={arabe ? "rtl" : "ltr"} lang={arabe ? "ar" : "en"} data-nom-marque>{arabe ? BRAND_NAME_AR : BRAND_NAME}</span>
            <span className="mt-0.5 block text-start text-xs text-sidebar-subtle" data-slogan-marque>{t("brand.tagline")}</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-2 text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-fg lg:hidden"
          aria-label={t("header.closeMenu")}
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>

      {/* Rubriques, par groupes */}
      <nav className="flex-1 overflow-y-auto px-3 pb-6">
        {groupesNavigation.map((groupe) => (
          <div key={groupe.key} className="mt-4 first:mt-1" data-groupe-nav={groupe.key}>
            <p className="m-0 px-3 pb-2 text-xs font-medium text-sidebar-subtle">{t(`nav.groups.${groupe.key}`)}</p>
            <ul className="m-0 list-none space-y-1 p-0">
              {groupe.items.map((item) => {
                const { key, href, icon: Icon, children } = item;
                const courant = isCurrent(pathname, item);
                // Rubrique dont une sous-rubrique est la page courante
                const ouverte = !!children?.some((c) => isCurrent(pathname, c));
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={onClose}
                      aria-current={courant ? "page" : undefined}
                      data-rubrique-nav={key}
                      className={[
                        "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.95rem] no-underline",
                        "transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent",
                        courant
                          ? "bg-sidebar-active font-bold text-white"
                          : ouverte
                            ? "font-bold text-white hover:bg-sidebar-hover"
                            : "font-medium text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-fg",
                      ].join(" ")}
                    >
                      {courant && (
                        // Liseré doré en fin de ligne (à gauche en arabe), comme la référence
                        <span className="absolute inset-y-0 end-0 w-[3px] rounded-full bg-brand-gold" aria-hidden="true" />
                      )}
                      <Icon
                        className={["size-5 shrink-0 transition-colors", courant || ouverte ? "text-brand-gold" : "text-sidebar-muted group-hover:text-sidebar-fg"].join(" ")}
                        aria-hidden="true"
                      />
                      <span className="truncate">{t(`nav.${key}`)}</span>
                    </Link>
                    {children && (
                      // Sous-rubriques, en retrait sous la rubrique
                      <ul className="m-0 mt-1 list-none space-y-0.5 border-s border-white/10 p-0 ms-[1.4rem] ps-2" data-sous-rubriques={key}>
                        {children.map((sous) => {
                          const SousIcone = sous.icon;
                          const sousCourant = isCurrent(pathname, sous);
                          return (
                            <li key={sous.key}>
                              <Link
                                href={sous.href}
                                onClick={onClose}
                                aria-current={sousCourant ? "page" : undefined}
                                data-sous-rubrique={sous.key}
                                className={[
                                  "group relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm no-underline",
                                  "transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent",
                                  sousCourant
                                    ? "bg-sidebar-active font-bold text-white"
                                    : "font-medium text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-fg",
                                ].join(" ")}
                              >
                                {sousCourant && <span className="absolute inset-y-0 end-0 w-[3px] rounded-full bg-brand-gold" aria-hidden="true" />}
                                <SousIcone className={["size-4 shrink-0", sousCourant ? "text-brand-gold" : "text-sidebar-muted group-hover:text-sidebar-fg"].join(" ")} aria-hidden="true" />
                                <span className="truncate">{t(`nav.${sous.key}`)}</span>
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
          </div>
        ))}
      </nav>
    </aside>
  );
}
