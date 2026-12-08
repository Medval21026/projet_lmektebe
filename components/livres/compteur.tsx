"use client";

import { Minus, Plus } from "lucide-react";

type CompteurProps = {
  id: string;
  /** Texte saisi (gardé tel quel pour permettre une saisie en cours, ex. « - ») */
  valeur: string;
  onChange: (valeur: string) => void;
  min: number;
  max: number;
  /** Autorise une valeur négative (ajustement) */
  signe?: boolean;
  invalide?: boolean;
  libelleMoins: string;
  libellePlus: string;
  describedBy?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  /** Hauteur réduite (modales compactes) */
  compact?: boolean;
};

/** Champ numérique entier avec boutons − / + (bornés par min et max). */
export function Compteur({ id, valeur, onChange, min, max, signe, invalide, libelleMoins, libellePlus, describedBy, autoFocus, disabled, compact }: CompteurProps) {
  const nombre = /^[+-]?\d+$/.test(valeur.trim()) ? Number(valeur) : 0;
  const pas = (d: number) => onChange(String(Math.min(max, Math.max(min, nombre + d))));
  const bouton = `flex ${compact ? "w-9" : "w-11"} shrink-0 items-center justify-center bg-[#f2f5f2] text-page-fg transition-colors hover:bg-[#e4e9e4] disabled:cursor-not-allowed disabled:opacity-40`;

  return (
    // dir="ltr" : − à gauche, + à droite, comme un pavé numérique, dans les deux langues
    <div dir="ltr" className={`flex ${compact ? "h-10" : "h-11"} overflow-hidden rounded-lg border bg-white focus-within:border-[#2f7a52] focus-within:shadow-[0_0_0_0.25rem_rgba(69,164,104,0.25)] ${invalide ? "border-[#c2413a]" : "border-[#dfe5df]"}`}>
      <button type="button" className={`${bouton} border-e border-[#dfe5df]`} onClick={() => pas(-1)} disabled={disabled || nombre <= min}
        aria-label={libelleMoins} aria-controls={id} data-compteur="moins">
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <input
        id={id}
        type="text"
        inputMode={signe ? "text" : "numeric"}
        autoComplete="off"
        value={valeur}
        onChange={(e) => onChange(e.target.value.replace(signe ? /[^\d+-]/g : /\D/g, ""))}
        onFocus={(e) => e.target.select()}
        aria-invalid={invalide || undefined}
        aria-describedby={describedBy}
        autoFocus={autoFocus}
        disabled={disabled}
        className={`w-full min-w-0 border-0 bg-transparent px-1 text-center ${compact ? "text-base" : "text-lg"} font-semibold tabular-nums text-page-fg outline-none`}
      />
      <button type="button" className={`${bouton} border-s border-[#dfe5df]`} onClick={() => pas(1)} disabled={disabled || nombre >= max}
        aria-label={libellePlus} aria-controls={id} data-compteur="plus">
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
