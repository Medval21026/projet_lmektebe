"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Download, WifiOff, X } from "lucide-react";

/** Événement « beforeinstallprompt » de Chrome / Edge (non standard, donc typé ici). */
type InvitationInstallation = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const CLE_REFUS = "dar-taysir-installation-refusee";
const DUREE_REFUS = 30 * 24 * 3600 * 1000; // l'invitation ne revient pas avant 30 jours

/**
 * Application installable (PWA) :
 *  - enregistre le service worker (production uniquement) ;
 *  - propose discrètement « Installer l'application » quand le navigateur le permet
 *    (Chrome Android, Edge…), jamais dans l'application déjà installée ;
 *  - signale l'absence de connexion : ventes, achats et opérations de stock impossibles.
 */
export function ApplicationInstallable() {
  const t = useTranslations("pwa");
  const [invitation, setInvitation] = useState<InvitationInstallation | null>(null);
  const [horsLigne, setHorsLigne] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch((e) => console.warn("Service worker :", e));
    }

    const surInvitation = (e: Event) => {
      e.preventDefault(); // pas de bandeau automatique : notre bouton discret à la place
      const refus = Number(localStorage.getItem(CLE_REFUS) ?? 0);
      if (Date.now() - refus < DUREE_REFUS) return;
      setInvitation(e as InvitationInstallation);
    };
    const surInstallee = () => setInvitation(null);
    const surConnexion = () => setHorsLigne(!navigator.onLine);

    surConnexion();
    window.addEventListener("beforeinstallprompt", surInvitation);
    window.addEventListener("appinstalled", surInstallee);
    window.addEventListener("online", surConnexion);
    window.addEventListener("offline", surConnexion);
    return () => {
      window.removeEventListener("beforeinstallprompt", surInvitation);
      window.removeEventListener("appinstalled", surInstallee);
      window.removeEventListener("online", surConnexion);
      window.removeEventListener("offline", surConnexion);
    };
  }, []);

  const installer = async () => {
    if (!invitation) return;
    await invitation.prompt();
    await invitation.userChoice.catch(() => null);
    setInvitation(null); // l'invitation ne peut servir qu'une fois
  };
  const plusTard = () => {
    localStorage.setItem(CLE_REFUS, String(Date.now()));
    setInvitation(null);
  };

  return (
    <>
      {horsLigne && (
        <div role="status" className="fixed inset-x-0 top-0 z-[1200] flex items-center justify-center gap-2 bg-[#7a2620] px-4 py-2 text-center text-sm font-medium text-white" data-hors-ligne>
          <WifiOff className="size-4 shrink-0" aria-hidden="true" />
          {t("offline")}
        </div>
      )}
      {invitation && (
        <div className="fixed bottom-4 start-4 z-[1050] flex max-w-[calc(100vw-2rem)] items-center gap-1 rounded-2xl border border-white/10 bg-sidebar p-1.5 text-white shadow-lg" data-installer-pwa>
          <button type="button" onClick={installer} className="inline-flex h-9 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-white transition-colors hover:bg-white/10">
            <Download className="size-4 text-brand-gold" aria-hidden="true" />
            {t("install")}
          </button>
          <button type="button" onClick={plusTard} aria-label={t("later")} title={t("later")}
            className="flex size-9 items-center justify-center rounded-xl text-sidebar-muted transition-colors hover:bg-white/10 hover:text-white">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}
