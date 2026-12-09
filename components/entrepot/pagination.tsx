import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { ChevronLeft, ChevronRight } from "lucide-react";

type Props = { chemin: string; page: number; total: number; parPage: number; parametres?: Record<string, string> };

/** Pagination simple (précédent / suivant) des historiques de l'entrepôt ; URL partageable. */
export async function Pagination({ chemin, page, total, parPage, parametres = {} }: Props) {
  const pages = Math.max(1, Math.ceil(total / parPage));
  if (pages <= 1) return null;
  const t = await getTranslations("entrepot.pagination");
  const format = await getFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const lien = (p: number) => {
    const q = new URLSearchParams(parametres);
    if (p > 1) q.set("page", String(p));
    const s = q.toString();
    return s ? `${chemin}?${s}` : chemin;
  };
  const bouton = "btn btn-outline-secondary btn-sm inline-flex h-9 items-center gap-1";
  return (
    <nav aria-label={t("label")} className="flex items-center justify-between gap-3" data-pagination>
      {page > 1
        ? <Link href={lien(page - 1)} className={bouton} data-page-precedente><ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />{t("previous")}</Link>
        : <span />}
      <span className="text-sm text-page-muted tabular-nums" data-page-courante={page}>{t("status", { page: nombre(Math.min(page, pages)), pages: nombre(pages) })}</span>
      {page < pages
        ? <Link href={lien(page + 1)} className={bouton} data-page-suivante>{t("next")}<ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" /></Link>
        : <span />}
    </nav>
  );
}
