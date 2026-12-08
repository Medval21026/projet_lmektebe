import type { LucideIcon } from "lucide-react";

type StatCardProps = {
  icon: LucideIcon;
  value: string;
  label: string;
  hint?: string;
  tone: keyof typeof tones;
  /** Conservé pour compatibilité : toutes les tuiles ont désormais le même format */
  compact?: boolean;
};

const tones = {
  green: "bg-[#e8f1eb] text-[#1b5e3b]",
  blue: "bg-[#e7eef9] text-[#2b5fb4]",
  amber: "bg-[#fbf1dc] text-[#9a6a00]",
  slate: "bg-[#eef2ee] text-[#4a5a50]",
  rose: "bg-[#fbe9e7] text-[#b23b31]",
};

/**
 * Tuile de statistique de l'identité visuelle : icône teintée dans une pastille,
 * libellé gris et grand chiffre (précision facultative en dessous).
 */
export function StatCard({ icon: Icon, value, label, hint, tone }: StatCardProps) {
  return (
    <div className="card h-full">
      <div className="card-body flex items-center gap-4 p-4 sm:p-5">
        <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl sm:size-12 ${tones[tone]}`}>
          <Icon className="size-5 sm:size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="m-0 text-xs font-medium leading-snug text-page-muted sm:text-sm">{label}</p>
          <p className="m-0 mt-0.5 break-words text-xl font-bold leading-tight text-page-fg tabular-nums sm:text-[1.65rem]" data-stat-valeur>{value}</p>
          {hint && <p className="m-0 mt-0.5 text-xs leading-snug text-page-subtle">{hint}</p>}
        </div>
      </div>
    </div>
  );
}
