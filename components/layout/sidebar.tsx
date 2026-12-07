"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, X } from "lucide-react";
import { isActive, navigation } from "./navigation";

type SidebarProps = {
  open: boolean;
  onClose: () => void;
};

export function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();

  return (
    <aside
      id="sidebar"
      aria-label="Navigation principale"
      className={[
        "fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-stone-200 bg-white",
        "transition-transform duration-200 ease-out lg:w-64 lg:translate-x-0",
        open ? "translate-x-0 shadow-xl lg:shadow-none" : "-translate-x-full",
      ].join(" ")}
    >
      {/* Marque */}
      <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-stone-200 px-5">
        <Link href="/" onClick={onClose} className="flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-brand-600">
          <span className="flex size-9 items-center justify-center rounded-lg bg-brand-700 text-white">
            <BookOpen className="size-5" aria-hidden="true" />
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-semibold tracking-wide text-stone-900">DAR AL-TAYSIR</span>
            <span className="block text-left text-xs text-stone-500" lang="ar" dir="rtl">دار التيسير</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-2 text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 lg:hidden"
          aria-label="Fermer le menu"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>

      {/* Rubriques */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {navigation.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  onClick={onClose}
                  aria-current={active ? "page" : undefined}
                  className={[
                    "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium",
                    "transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-brand-600",
                    active
                      ? "bg-brand-50 text-brand-800"
                      : "text-stone-600 hover:bg-stone-100 hover:text-stone-900",
                  ].join(" ")}
                >
                  {active && (
                    <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-brand-600" aria-hidden="true" />
                  )}
                  <Icon
                    className={[
                      "size-5 shrink-0 transition-colors",
                      active ? "text-brand-700" : "text-stone-400 group-hover:text-stone-600",
                    ].join(" ")}
                    aria-hidden="true"
                  />
                  <span className="truncate">{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
