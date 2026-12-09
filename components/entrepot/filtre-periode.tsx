import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CalendarRange } from "lucide-react";
import { PERIODES, type CodePeriode, type Periode } from "@/lib/livres/entrepot-types";

type Props = {
  /** Page cible (ex. /entrepot/ventes) */
  chemin: string;
  periode: Periode;
  /** Période utilisée sans paramètre dans l'URL */
  parDefaut: CodePeriode;
  /** Autres paramètres de l'URL à conserver (filtres de la page) */
  parametres?: Record<string, string>;
};

/**
 * Filtre de dates de l'entrepôt : raccourcis (7 jours, 30 jours, ce mois, cette année,
 * tout) et période personnalisée (du / au). Simples liens et formulaire GET :
 * l'URL est partageable et la page fonctionne sans JavaScript.
 */
export async function FiltrePeriode({ chemin, periode, parDefaut, parametres = {} }: Props) {
  const t = await getTranslations("entrepot.period");
  const lien = (code: CodePeriode) => {
    const p = new URLSearchParams(parametres);
    if (code !== parDefaut) p.set("periode", code);
    const q = p.toString();
    return q ? `${chemin}?${q}` : chemin;
  };

  return (
    <div className="card flex-row flex-wrap items-center gap-3 p-2.5" data-filtre-periode={periode.code}>
      <nav aria-label={t("label")} className="min-w-0 max-w-full">
        <ul className="m-0 inline-flex max-w-full list-none gap-1 overflow-x-auto p-0 scrollbar-none">
          {PERIODES.map((code) => {
            const actif = periode.code === code;
            return (
              <li key={code}>
                <Link href={lien(code)} scroll={false} aria-current={actif ? "page" : undefined} data-periode={code}
                  className={`inline-flex items-center whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold no-underline transition-colors ${
                    actif ? "bg-[#1b5e3b] text-white" : "text-page-muted hover:bg-[#f2f5f2] hover:text-page-fg"
                  }`}>
                  {t(`presets.${code}`)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {/* Période personnalisée : dates incluses (heure de Nouakchott) */}
      <form method="get" action={chemin} className="flex flex-wrap items-end gap-2 xl:ms-auto" data-periode-perso>
        {Object.entries(parametres).map(([cle, valeur]) => <input key={cle} type="hidden" name={cle} value={valeur} />)}
        <label className="text-xs font-medium text-page-muted">{t("from")}
          <input type="date" name="du" defaultValue={periode.code === "perso" ? periode.du ?? "" : ""} dir="ltr"
            className={`form-control form-control-sm mt-1 h-9 ${periode.code === "perso" ? "border-[#1b5e3b]" : ""}`} data-du />
        </label>
        <label className="text-xs font-medium text-page-muted">{t("to")}
          <input type="date" name="au" defaultValue={periode.code === "perso" ? periode.au ?? "" : ""} dir="ltr"
            className={`form-control form-control-sm mt-1 h-9 ${periode.code === "perso" ? "border-[#1b5e3b]" : ""}`} data-au />
        </label>
        <button type="submit" className={`btn btn-sm inline-flex h-9 items-center gap-1.5 ${periode.code === "perso" ? "btn-primary" : "btn-outline-secondary"}`} data-appliquer-periode>
          <CalendarRange className="size-4" aria-hidden="true" />{t("apply")}
        </button>
      </form>
    </div>
  );
}
