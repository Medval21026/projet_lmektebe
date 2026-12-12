"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useLocale } from "next-intl";
import { Header } from "./header";
import { Sidebar } from "./sidebar";
import { FilArianeProvider } from "./fil-ariane";

/** Page sans menu ni en-tête (connexion) : elle a sa propre mise en page. */
const PAGES_SANS_CADRE = ["/connexion"];

export function AppShell({ children, email }: { children: ReactNode; email: string | null }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pathname = usePathname();
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);
  const locale = useLocale();

  // Petit écran : fermeture avec Échap et blocage du défilement derrière le panneau.
  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [sidebarOpen]);

  if (PAGES_SANS_CADRE.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return <>{children}</>;

  return (
    <FilArianeProvider>
    <div className="min-h-dvh">
      {/* key : remontage au changement de langue, pour que le panneau ne traverse
          pas l'écran en passant de gauche (LTR) à droite (RTL). */}
      <Sidebar key={locale} open={sidebarOpen} onClose={closeSidebar} />

      {/* Voile derrière le panneau sur petit écran */}
      <div
        onClick={closeSidebar}
        aria-hidden="true"
        className={[
          "fixed inset-0 z-30 bg-sidebar/50 transition-opacity duration-200 lg:hidden",
          sidebarOpen ? "opacity-100" : "pointer-events-none opacity-0",
        ].join(" ")}
      />

      <div className="flex min-h-dvh flex-col lg:ps-72">
        <Header sidebarOpen={sidebarOpen} onOpenSidebar={() => setSidebarOpen(true)} email={email} />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
    </FilArianeProvider>
  );
}
