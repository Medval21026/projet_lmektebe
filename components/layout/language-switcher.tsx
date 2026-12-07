"use client";

import { useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { setLocale } from "@/i18n/actions";
import { localeNames, localeSwitcherOrder } from "@/i18n/config";

export function LanguageSwitcher() {
  const t = useTranslations("language");
  const current = useLocale();
  const [pending, startTransition] = useTransition();

  return (
    <div
      role="group"
      aria-label={t("label")}
      aria-busy={pending}
      className="flex shrink-0 items-center rounded-lg border border-shell-border p-0.5"
    >
      {localeSwitcherOrder.map((locale) => {
        const active = locale === current;
        return (
          <button
            key={locale}
            type="button"
            lang={locale}
            aria-pressed={active}
            aria-label={localeNames[locale].full}
            disabled={pending}
            onClick={() => {
              if (!active) startTransition(() => setLocale(locale));
            }}
            className={[
              "rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150",
              "focus-visible:outline-2 focus-visible:outline-shell-accent disabled:cursor-wait",
              active ? "bg-shell-active text-shell-fg" : "text-shell-muted hover:bg-shell-hover hover:text-shell-fg",
            ].join(" ")}
          >
            <span className="sm:hidden">{localeNames[locale].short}</span>
            <span className="hidden sm:inline">{localeNames[locale].full}</span>
          </button>
        );
      })}
    </div>
  );
}
