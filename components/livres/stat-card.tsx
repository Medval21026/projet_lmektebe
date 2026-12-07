import type { LucideIcon } from "lucide-react";

type StatCardProps = {
  icon: LucideIcon;
  value: string;
  label: string;
  hint?: string;
  tone: keyof typeof tones;
  /** Version compacte (icône à côté du chiffre) pour les bandeaux de statistiques */
  compact?: boolean;
};

const tones = {
  green: "bg-[#e8f5ee] text-[#22804f]",
  blue: "bg-[#e8f0fb] text-[#2f6fd1]",
  amber: "bg-[#fdf3e2] text-[#a45f00]",
  slate: "bg-[#eef1f5] text-[#4d596e]",
};

/** Tuile de statistique (carte Bootstrap) : libellé, valeur, précision. */
export function StatCard({ icon: Icon, value, label, hint, tone, compact }: StatCardProps) {
  if (compact) {
    return (
      <div className="card h-full">
        <div className="card-body flex items-center gap-3 p-4">
          <span className={`hidden size-10 shrink-0 items-center justify-center rounded-xl sm:flex ${tones[tone]}`}>
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="m-0 text-xs font-medium leading-snug text-page-muted">{label}</p>
            <p className="m-0 break-words text-xl font-semibold leading-tight text-page-fg sm:text-2xl" data-stat-valeur>{value}</p>
            {hint && <p className="m-0 text-xs leading-snug text-page-subtle">{hint}</p>}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="card h-full">
      <div className="card-body flex flex-col gap-3 p-5">
        <span className={`flex size-11 items-center justify-center rounded-xl ${tones[tone]}`}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div>
          <p className="m-0 text-sm font-medium text-page-muted">{label}</p>
          <p className="m-0 text-3xl font-semibold leading-tight text-page-fg" data-stat-valeur>{value}</p>
          {hint && <p className="m-0 mt-0.5 text-xs text-page-subtle">{hint}</p>}
        </div>
      </div>
    </div>
  );
}
