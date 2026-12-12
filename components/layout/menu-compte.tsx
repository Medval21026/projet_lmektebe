"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { CircleUserRound, LogOut, UserCog } from "lucide-react";
import { seDeconnecter } from "@/app/connexion/actions";

/**
 * Menu du compte dans l'en-tête : adresse connectée, « Mon compte », déconnexion.
 * Ouvert et fermé uniquement au clic / toucher sur l'icône (jamais au survol) ;
 * fermé aussi par un clic à l'extérieur, la touche Échap ou le choix d'une option.
 */
export function MenuCompte({ email }: { email: string }) {
  const t = useTranslations("account");
  const [ouvert, setOuvert] = useState(false);
  const racine = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const idMenu = useId();
  const pathname = usePathname();

  // Changement de page : menu refermé
  useEffect(() => setOuvert(false), [pathname]);

  useEffect(() => {
    if (!ouvert) return;
    // pointerdown couvre la souris, le stylet et le toucher
    const exterieur = (e: PointerEvent) => {
      if (!racine.current?.contains(e.target as Node)) setOuvert(false);
    };
    const echap = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOuvert(false); bouton.current?.focus(); }
    };
    document.addEventListener("pointerdown", exterieur, true);
    document.addEventListener("keydown", echap);
    return () => {
      document.removeEventListener("pointerdown", exterieur, true);
      document.removeEventListener("keydown", echap);
    };
  }, [ouvert]);

  const option = "flex w-full items-center gap-2 border-0 bg-transparent px-3 py-2 text-start text-sm no-underline transition-colors hover:bg-page focus-visible:bg-page focus-visible:outline-none";

  return (
    <div ref={racine} className="relative" data-menu-compte>
      <button ref={bouton} type="button" onClick={() => setOuvert((o) => !o)}
        className="flex items-center gap-1.5 rounded-lg border-0 bg-transparent p-2 text-header-muted transition-colors hover:bg-header-hover hover:text-header-fg"
        aria-label={t("menu")} aria-haspopup="menu" aria-expanded={ouvert} aria-controls={idMenu} data-ouvrir-menu-compte>
        <CircleUserRound className="size-6" aria-hidden="true" />
      </button>
      {ouvert && (
        <div id={idMenu} role="menu" aria-label={t("menu")}
          className="absolute end-0 top-full z-[1060] mt-2 w-60 max-w-[calc(100vw-2rem)] rounded-xl border border-card-border bg-card py-1.5 shadow-lg"
          data-menu-compte-liste>
          <div className="px-3 pb-2 pt-1">
            <p className="m-0 text-xs text-page-muted">{t("signedInAs")}</p>
            <p className="m-0 truncate text-sm font-semibold text-page-fg rtl:text-right" dir="ltr" data-email-menu>{email}</p>
          </div>
          <hr className="my-1 border-card-border opacity-100" />
          <Link href="/compte" role="menuitem" onClick={() => setOuvert(false)}
            className={`${option} text-page-fg`} data-lien-compte>
            <UserCog className="size-4" aria-hidden="true" />{t("myAccount")}
          </Link>
          <form action={seDeconnecter} className="m-0">
            <button type="submit" role="menuitem"
              className={`${option} text-[#a3302a]`} data-se-deconnecter>
              <LogOut className="size-4 rtl:rotate-180" aria-hidden="true" />{t("logout")}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
