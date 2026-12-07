import type { LucideIcon } from "lucide-react";

type StatCardProps = {
  icon: LucideIcon;
  value: string;
  label: string;
  hint: string;
  tone: "green" | "blue";
};

const tones = {
  green: "bg-[#e8f5ee] text-[#22804f]",
  blue: "bg-[#e8f0fb] text-[#2f6fd1]",
};

/** Tuile de statistique (carte Bootstrap). */
export function StatCard({ icon: Icon, value, label, hint, tone }: StatCardProps) {
  return (
    <div className="card h-full">
      <div className="card-body flex flex-col gap-3 p-5">
        <span className={`flex size-11 items-center justify-center rounded-xl ${tones[tone]}`}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-3xl font-bold leading-tight text-page-fg">{value}</p>
          <p className="mt-1 text-sm font-medium text-page-fg">{label}</p>
          <p className="text-xs text-page-muted">{hint}</p>
        </div>
      </div>
    </div>
  );
}
