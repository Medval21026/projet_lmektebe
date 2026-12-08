"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Ban, CircleCheck, Clock, PackageCheck, PackageOpen, type LucideIcon } from "lucide-react";
import type { StatutDemande } from "@/lib/livres/demandes-types";

/** Apparence de chaque état : icône + libellé (jamais la couleur seule). */
export const STYLE_STATUT: Record<StatutDemande, { icone: LucideIcon; classe: string }> = {
  en_attente: { icone: Clock, classe: "bg-[#fbf1dc] text-[#7a5200]" },
  achete: { icone: PackageCheck, classe: "bg-[#e8f0fb] text-[#1f4f99]" },
  partiellement_livre: { icone: PackageOpen, classe: "bg-[#fdf3e2] text-[#7a4700]" },
  termine: { icone: CircleCheck, classe: "bg-[#e8f1eb] text-[#17533a]" },
  annule: { icone: Ban, classe: "bg-red-50 text-red-800" },
};

export function StatutDemandeBadge({ statut }: { statut: StatutDemande }) {
  const t = useTranslations("clientOrders.status");
  const { icone: Icone, classe } = STYLE_STATUT[statut];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${classe}`} data-statut-badge={statut}>
      <Icone className="size-3.5" aria-hidden="true" />
      {t(statut)}
    </span>
  );
}

/** Nombres, montants et dates au format de l'application (chiffres latins, MRU). */
export function useFormats() {
  const format = useFormatter();
  return {
    nombre: (n: number) => format.number(n, { numberingSystem: "latn" }),
    montant: (n: number) => format.number(n, { style: "currency", currency: "MRU", minimumFractionDigits: 0, maximumFractionDigits: 2, numberingSystem: "latn" }),
    date: (iso: string) => format.dateTime(new Date(iso), { day: "numeric", month: "short", year: "numeric", numberingSystem: "latn" }),
    dateHeure: (iso: string) => format.dateTime(new Date(iso), { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", numberingSystem: "latn" }),
  };
}
