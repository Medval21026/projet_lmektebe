"use client";

import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { getCurrentItem } from "./navigation";

type HeaderProps = {
  sidebarOpen: boolean;
  onOpenSidebar: () => void;
};

export function Header({ sidebarOpen, onOpenSidebar }: HeaderProps) {
  const pathname = usePathname();
  const current = getCurrentItem(pathname);

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b border-stone-200 bg-white/85 px-4 backdrop-blur sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onOpenSidebar}
        className="-ml-2 rounded-md p-2 text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 lg:hidden"
        aria-label="Ouvrir le menu"
        aria-controls="sidebar"
        aria-expanded={sidebarOpen}
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>

      <div className="flex min-w-0 items-center gap-2 text-sm">
        <span className="hidden font-semibold tracking-wide text-stone-500 sm:inline">DAR AL-TAYSIR</span>
        <span className="hidden text-stone-300 sm:inline" aria-hidden="true">/</span>
        <h1 className="truncate text-base font-semibold text-stone-900">{current?.label ?? "DAR AL-TAYSIR"}</h1>
      </div>

      {/* Zone profil : à ajouter lorsque l'authentification Supabase sera branchée. */}
    </header>
  );
}
