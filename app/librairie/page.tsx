import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Banknote, BookCopy, BookOpen, ChevronRight, ClipboardList, Coins, FileChartColumn, FileText, Layers, Plus } from "lucide-react";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { PageHeader } from "@/components/ui/page-header";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { LivresPlusVendus } from "@/components/livres/livres-plus-vendus";
import {
  listerLivresLibrairie,
  statistiquesLibrairie,
  ventesParLivreLibrairie,
} from "@/lib/livres/librairie";
import { livresPlusVendus } from "@/lib/livres/plus-vendus";

export const generateMetadata = () => sectionMetadata("bookstore");

/** « Ma librairie » : les chiffres importants de mes livres. */
export default async function LibrairiePage() {
  let donnees;
  try {
    const [livres, ventes, plusVendus] = await Promise.all([listerLivresLibrairie(), ventesParLivreLibrairie(), livresPlusVendus()]);
    donnees = { stats: await statistiquesLibrairie(livres, ventes), plusVendus };
  } catch (e) {
    console.error("Chargement de « Ma librairie » :", e);
    return <ErreurChargement />;
  }
  const { stats, plusVendus } = donnees;

  const t = await getTranslations("librairie");
  const tn = await getTranslations("nav");
  const tp = await getTranslations("pages");
  const format = await getFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });

  // Montant et unité séparés (unité plus petite, comme la maquette)
  const parties = (n: number) => {
    const p = format.number(n, { style: "currency", currency: "MRU", maximumFractionDigits: 0, numberingSystem: "latn" });
    const chiffres = format.number(n, { maximumFractionDigits: 0, numberingSystem: "latn" });
    return { chiffres, unite: p.replace(chiffres, "").replace(/[\u00a0\u202f\u200f\s]+/g, " ").trim() };
  };
  const ca = parties(stats.chiffreAffaires);
  const valeur = parties(stats.valeurStock);
  const disponibles = stats.nombreLivres - stats.enRupture;
  const venteMoyenne = stats.nombreVentes > 0 ? stats.chiffreAffaires / stats.nombreVentes : 0;
  const partDisponible = stats.nombreLivres > 0 ? (disponibles / stats.nombreLivres) * 100 : 0;

  const tuile = (Icone: typeof BookOpen, teinte: string, libelle: string, valeurAffichee: React.ReactNode, bas: React.ReactNode) => (
    <div className="card h-full p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="m-0 text-sm font-medium text-page-muted">{libelle}</p>
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${teinte}`}><Icone className="size-4" aria-hidden="true" /></span>
      </div>
      <p className="m-0 mt-3 whitespace-nowrap text-[1.7rem] font-bold leading-tight text-page-fg tabular-nums" data-stat-valeur>{valeurAffichee}</p>
      <div className="mt-2 text-xs text-page-muted">{bas}</div>
    </div>
  );

  return (
    <section className="space-y-6">
      <PageHeader titre={tn("bookstore")} description={tp("bookstore")}
        actions={
          <>
            <Link href="/librairie/rapports" className="btn btn-outline-secondary inline-flex h-11 shrink-0 items-center gap-2 px-4 no-underline" data-rapport-ventes>
              <FileChartColumn className="size-4" aria-hidden="true" />{t("dashboard.salesReport")}
            </Link>
            <Link href="/librairie/livres" className="btn btn-primary inline-flex h-11 shrink-0 items-center gap-2 px-5">
              <BookCopy className="size-4" aria-hidden="true" />
              {t("dashboard.openBooks")}
            </Link>
          </>
        } />

      {/* Chiffre d'affaires (carte verte) et stock (3 tuiles) */}
      <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-[1.45fr_1fr_1fr_1fr]" data-stats="librairie">
        <div className="flex flex-col justify-between gap-5 rounded-2xl bg-sidebar p-5 text-white shadow-sm md:col-span-3 xl:col-span-1" data-carte-ventes>
          <div className="flex items-start justify-between gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-white/10 text-brand-gold"><Banknote className="size-5" aria-hidden="true" /></span>
            <div className="text-end">
              <p className="m-0 text-sm text-sidebar-muted">{t("stats.revenue")}</p>
              <p className="m-0 mt-1 whitespace-nowrap text-[2.1rem] font-bold leading-tight tabular-nums" data-stat-valeur>
                {ca.chiffres} <span className="text-base font-semibold text-sidebar-muted">{ca.unite}</span>
              </p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 border-t border-white/10 pt-4">
            <div><p className="m-0 text-xs text-sidebar-muted">{t("stats.sold")}</p><p className="m-0 mt-1 text-lg font-bold tabular-nums">{nombre(stats.exemplairesVendus)}</p></div>
            <div><p className="m-0 text-xs text-sidebar-muted">{t("dashboard.salesCount")}</p><p className="m-0 mt-1 text-lg font-bold tabular-nums">{nombre(stats.nombreVentes)}</p></div>
            <div><p className="m-0 text-xs text-sidebar-muted">{t("dashboard.averageSale")}</p><p className="m-0 mt-1 whitespace-nowrap text-lg font-bold text-brand-gold tabular-nums">{nombre(Math.round(venteMoyenne))}</p></div>
          </div>
        </div>
        {tuile(BookOpen, "bg-[#e8f1eb] text-[#1b5e3b]", t("stats.books"), nombre(stats.nombreLivres), t("dashboard.booksTitles"))}
        {tuile(Layers, "bg-[#e7eef9] text-[#2b5fb4]", t("stats.copies"), nombre(stats.exemplaires),
          stats.enRupture > 0
            ? <span className="inline-flex rounded-full bg-[#fbe9e7] px-2 py-0.5 font-semibold text-[#b23b31]">{t("dashboard.outOfStockPill", { count: stats.enRupture, n: nombre(stats.enRupture) })}</span>
            : t("dashboard.noOutOfStock"))}
        {tuile(Coins, "bg-[#fbf1dc] text-[#9a6a00]", t("stats.stockValue"), <>{valeur.chiffres} <span className="text-sm font-semibold text-page-muted">{valeur.unite}</span></>, t("dashboard.atSalePrice"))}
      </div>

      {/* Livres les plus vendus ; à côté : état du stock et actions rapides */}
      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <LivresPlusVendus livres={plusVendus} />
        <div className="grid content-start gap-4">
          <section className="card p-5" aria-labelledby="etat-stock-titre" data-etat-stock>
            <h2 id="etat-stock-titre" className="m-0 text-lg font-bold text-page-fg">{t("dashboard.stockStatus")}</h2>
            <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-[#eef2ee]" role="img" aria-label={t("dashboard.stockStatusAria", { available: nombre(disponibles), out: nombre(stats.enRupture) })}>
              <span className="h-full bg-[#1b5e3b]" style={{ width: `${partDisponible}%` }} />
              {stats.enRupture > 0 && <span className="h-full bg-[#c2413a]" style={{ width: `${100 - partDisponible}%`, minWidth: 6 }} />}
            </div>
            <ul className="m-0 mt-4 list-none space-y-2 p-0 text-sm">
              <li className="flex items-center justify-between gap-2"><span className="inline-flex items-center gap-2 text-page-muted"><span className="size-2.5 rounded-sm bg-[#1b5e3b]" aria-hidden="true" />{t("dashboard.available")}</span><span className="font-bold text-page-fg tabular-nums">{nombre(disponibles)}</span></li>
              <li className="flex items-center justify-between gap-2"><span className="inline-flex items-center gap-2 text-page-muted"><span className="size-2.5 rounded-sm bg-[#c2413a]" aria-hidden="true" />{t("dashboard.outOfStock")}</span><span className="font-bold text-page-fg tabular-nums">{nombre(stats.enRupture)}</span></li>
            </ul>
            {stats.enRupture > 0 && (
              <Link href="/librairie/livres?stock=rupture" className="btn mt-4 inline-flex h-10 w-full items-center justify-center gap-1.5 border-[#f3cfcb] bg-[#fdf0ee] text-sm font-semibold text-[#a3302a] no-underline hover:bg-[#fbe4e1] hover:text-[#8a2621]" data-voir-ruptures>
                {t("dashboard.viewOutOfStock")}<ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
              </Link>
            )}
          </section>

          <section className="card p-5" aria-labelledby="actions-rapides-titre" data-actions-rapides>
            <h2 id="actions-rapides-titre" className="m-0 text-lg font-bold text-page-fg">{t("dashboard.quickActions")}</h2>
            <ul className="m-0 mt-4 list-none space-y-2.5 p-0">
              {[
                { href: "/librairie/livres", icone: Plus, teinte: "bg-[#e8f1eb] text-[#1b5e3b]", libelle: t("dashboard.actionAddBook") },
                { href: "/librairie/demandes-clients", icone: ClipboardList, teinte: "bg-[#fbf1dc] text-[#9a6a00]", libelle: t("dashboard.actionClientOrders") },
                { href: "/librairie/paiements", icone: FileText, teinte: "bg-[#e7eef9] text-[#2b5fb4]", libelle: t("dashboard.actionPayments") },
              ].map((a) => (
                <li key={a.href}>
                  <Link href={a.href} className="flex items-center gap-3 rounded-xl bg-[#f4f6f3] px-3 py-2.5 text-sm font-semibold text-page-fg no-underline transition-colors hover:bg-[#eaeeea]">
                    <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${a.teinte}`}><a.icone className="size-4" aria-hidden="true" /></span>
                    {a.libelle}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </section>
  );
}
