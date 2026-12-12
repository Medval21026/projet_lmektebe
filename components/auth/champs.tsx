"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, CheckCircle2, Eye, EyeOff } from "lucide-react";
import type { CleErreurAuth } from "@/lib/auth/types";

type ChampProps = {
  id: string;
  name: string;
  label: string;
  type?: "email" | "password" | "text";
  autoComplete: string;
  defaultValue?: string;
  aide?: string;
  invalide?: boolean;
  disabled?: boolean;
  required?: boolean;
};

/** Champ de formulaire d'authentification ; un mot de passe peut être affiché ou masqué. */
export function ChampAuth({ id, name, label, type = "text", autoComplete, defaultValue, aide, invalide, disabled, required = true }: ChampProps) {
  const t = useTranslations("auth");
  const [visible, setVisible] = useState(false);
  const motDePasse = type === "password";
  return (
    <div>
      <label htmlFor={id} className="form-label mb-1 text-sm font-semibold text-page-fg">{label}</label>
      <div className={motDePasse ? "input-group" : undefined}>
        <input
          id={id}
          name={name}
          type={motDePasse && visible ? "text" : type}
          dir={type === "email" || motDePasse ? "ltr" : undefined}
          autoComplete={autoComplete}
          defaultValue={defaultValue}
          required={required}
          disabled={disabled}
          spellCheck={false}
          autoCapitalize="none"
          className={`form-control ${invalide ? "is-invalid" : ""}`}
          aria-invalid={invalide || undefined}
          aria-describedby={aide ? `${id}-aide` : undefined}
          data-champ-auth={name}
        />
        {motDePasse && (
          <button type="button" className="btn btn-outline-secondary" onClick={() => setVisible((v) => !v)}
            aria-label={visible ? t("hidePassword") : t("showPassword")} aria-pressed={visible} aria-controls={id} disabled={disabled}>
            {visible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
          </button>
        )}
      </div>
      {aide && <p id={`${id}-aide`} className="m-0 mt-1 text-xs text-page-muted">{aide}</p>}
    </div>
  );
}

export function MessageErreurAuth({ erreur }: { erreur: CleErreurAuth }) {
  const t = useTranslations("auth.errors");
  return (
    <p className="m-0 flex items-start gap-1.5 rounded-md bg-red-50 px-3 py-2 text-sm text-[#a3302a]" role="alert" data-erreur-auth={erreur}>
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{t(erreur)}
    </p>
  );
}

export function MessageSuccesAuth({ children, cle }: { children: ReactNode; cle: string }) {
  return (
    <p className="m-0 flex items-start gap-1.5 rounded-md border border-[#d3e5da] bg-[#eef6f1] px-3 py-2 text-sm text-[#17533a]" role="status" data-succes-auth={cle}>
      <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span>{children}</span>
    </p>
  );
}
