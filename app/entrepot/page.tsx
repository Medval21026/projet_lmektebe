import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { AlertTriangle, Banknote, BookOpen, ChevronRight, Coins, Layers } from "lucide-react";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { LivresPlusVendus } from "@/components/livres/livres-plus-vendus";
import { PageHeader } from "@/components/ui/page-header";
import { FiltrePeriode } from "@/components/entrepot/filtre-periode";
import { CourbeChiffreAffaires, HistogrammeVentes } from "@/components/entrepot/graphiques";
import { BoutonVenteMultiple } from "@/components/entrepot/vente-multiple-modal";
import { vendrePlusieursLivresEntrepot } from "@/app/entrepot/actions";
import { lignesVentesEntrepot, listerLivresEntrepot } from "@/lib/livres/entrepot";
import { calculerStatistiquesEntrepot, etatStockEntrepot, JOURS_MAX, lirePeriode, SEUIL_STOCK_FAIBLE_ENTREPOT, type CodePeriode } from "@/lib/livres/entrepot-types";
import { jourLocal } from "@/lib/livres/reglements-types";
import { formaterMontant } from "@/lib/format/montant";

type Props = { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

// Comme « Ma librairie » : la vue d'ensemble porte le nom de l'espace (onglet et titre)
export const generateMetadata = () => sectionMetadata("warehouse");

const PAR_DEFAUT: CodePeriode = "30j";
const NOMBRE_MOINS_VENDUS = 5;
const NOMBRE_ALERTES = 8;

/**
 * Vue d'ensemble / statistiques de l'Entrepôt, calculées UNIQUEMENT à partir de
 * ses livres, de son stock et de ses ventes. Stock : état actuel ; ventes :
 * période choisie (30 derniers jours par défaut).
 */
export default async function EntrepotPage({ searchParams }: Props) {
  const parametres = await searchParams;
  const aujourdhui = jourLocal(new Date());
  const periode = lirePeriode(parametres, aujourdhui, PAR_DEFAUT);

  let donnees;
  try {
    const [livres, lignes] = await Promise.all([listerLivresEntrepot(), lignesVentesEntrepot()]);
    donnees = { livres, stats: calculerStatistiquesEntrepot(lignes, livres, periode, aujourdhui) };
  } catch (e) {
    console.error("Chargement des statistiques de l'entrepôt :", e);
    return <ErreurChargement />;
  }
  const { livres, stats } = donnees;

  const t = await getTranslations("entrepot.stats");
  const tn = await getTranslations("nav");
  const tp = await getTranslations("pages");
  const tTypes = await getTranslations("common.bookTypes");
  const format = await getFormatter();
  const locale = await getLocale();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);
  const jour = (j: string) => format.dateTime(new Date(`${j}T12:00:00Z`), { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC", numberingSystem: "latn" });
  const parties = (n: number) => { const [chiffres, ...unite] = montant(n).split(" "); return { chiffres, unite: unite.join(" ") }; };

  const textePeriode = periode.du && periode.au ? t("periodRange", { from: jour(periode.du), to: jour(periode.au) })
    : periode.du ? t("periodFrom", { from: jour(periode.du) }) : periode.au ? t("periodTo", { to: jour(periode.au) }) : t("periodAll");
  const ca = parties(stats.chiffreAffaires);
  const valeurStock = Math.round(livres.reduce((s, l) => s + l.stock * Math.round(l.prixVente * 100), 0)) / 100;
  const valeur = parties(valeurStock);
  const venteMoyenne = stats.nombreVentes > 0 ? stats.chiffreAffaires / stats.nombreVentes : 0;
  const totalType = stats.parType.reduce((s, p) => s + p.quantite, 0);
  const pct = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
  const etats = [
    { cle: "disponible" as const, nombre: stats.disponibles, couleur: "bg-[#1b5e3b]", libelle: t("stockAvailable") },
    { cle: "faible" as const, nombre: stats.stockFaible, couleur: "bg-[#f4b740]", libelle: t("stockLow", { n: nombre(SEUIL_STOCK_FAIBLE_ENTREPOT) }) },
    { cle: "rupture" as const, nombre: stats.enRupture, couleur: "bg-[#c2413a]", libelle: t("stockOut") },
  ];

  const tuile = (Icone: typeof BookOpen, teinte: string, libelle: string, valeurAffichee: React.ReactNode, bas: React.ReactNode, cle: string) => (
    <div className="card h-full p-5" data-tuile={cle}>
      <div className="flex items-start justify-between gap-3">
        <p className="m-0 text-sm font-medium text-page-muted">{libelle}</p>
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${teinte}`}><Icone className="size-4" aria-hidden="true" /></span>
      </div>
      <p className="m-0 mt-3 whitespace-nowrap text-[1.7rem] font-bold leading-tight text-page-fg tabular-nums" data-stat-valeur>{valeurAffichee}</p>
      <div className="mt-2 text-xs text-page-muted">{bas}</div>
    </div>
  );

  return (
    <section className="space-y-6" data-espace="entrepot">
      <PageHeader titre={tn("warehouse")} description={tp("warehouseOverview")}
        actions={<BoutonVenteMultiple livres={livres} vendre={vendrePlusieursLivresEntrepot} />} />

      <FiltrePeriode chemin="/entrepot" periode={periode} parDefaut={PAR_DEFAUT} />

      {/* Ventes de la période (carte verte) et stock actuel (3 tuiles) */}
      <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-[1.45fr_1fr_1fr_1fr]" data-stats="entrepot">
        <div className="flex flex-col justify-between gap-5 rounded-2xl bg-sidebar p-5 text-white shadow-sm md:col-span-3 xl:col-span-1" data-carte-ventes>
          <div className="flex items-start justify-between gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-white/10 text-brand-gold"><Banknote className="size-5" aria-hidden="true" /></span>
            <div className="text-end">
              <p className="m-0 text-sm text-sidebar-muted">{t("revenue")}</p>
              <p className="m-0 mt-1 whitespace-nowrap text-[2.1rem] font-bold leading-tight tabular-nums" data-stat-valeur data-ca={stats.chiffreAffaires}>
                {ca.chiffres} <span className="text-base font-semibold text-sidebar-muted">{ca.unite}</span>
              </p>
              <p className="m-0 mt-0.5 text-xs text-sidebar-muted" data-texte-periode>{textePeriode}</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 border-t border-white/10 pt-4">
            <div><p className="m-0 text-xs text-sidebar-muted">{t("sold")}</p><p className="m-0 mt-1 text-lg font-bold tabular-nums" data-quantite-vendue={stats.quantiteVendue}>{nombre(stats.quantiteVendue)}</p></div>
            <div><p className="m-0 text-xs text-sidebar-muted">{t("salesCountLabel")}</p><p className="m-0 mt-1 text-lg font-bold tabular-nums" data-nombre-ventes={stats.nombreVentes}>{nombre(stats.nombreVentes)}</p></div>
            <div><p className="m-0 text-xs text-sidebar-muted">{t("averageSale")}</p><p className="m-0 mt-1 whitespace-nowrap text-lg font-bold text-brand-gold tabular-nums">{montant(venteMoyenne)}</p></div>
          </div>
        </div>
        {tuile(BookOpen, "bg-[#e8f1eb] text-[#1b5e3b]", t("books"), <span data-nombre-livres={stats.nombreLivres}>{nombre(stats.nombreLivres)}</span>, t("booksHint"), "livres")}
        {tuile(Layers, "bg-[#e7eef9] text-[#2b5fb4]", t("stock"), <span data-stock-total={stats.stockTotal}>{nombre(stats.stockTotal)}</span>,
          stats.enRupture > 0
            ? <span className="inline-flex rounded-full bg-[#fbe9e7] px-2 py-0.5 font-semibold text-[#b23b31]">{t("outOfStockPill", { count: stats.enRupture, n: nombre(stats.enRupture) })}</span>
            : t("stockHint"), "stock")}
        {tuile(Coins, "bg-[#fbf1dc] text-[#9a6a00]", t("stockValue"), <>{valeur.chiffres} <span className="text-sm font-semibold text-page-muted">{valeur.unite}</span></>, t("atSalePrice"), "valeur")}
      </div>

      {/* Ventes par jour et par mois */}
      <div className="grid gap-4 xl:grid-cols-2">
        <HistogrammeVentes id="ventes-jour" points={stats.parJour} granularite="jour" titre={t("byDay")}
          sousTitre={stats.joursTronques ? t("byDayTruncated", { n: JOURS_MAX }) : t("byDayHint")} />
        <HistogrammeVentes id="ventes-mois" points={stats.parMois} granularite="mois" titre={t("byMonth")} sousTitre={t("byMonthHint")} />
      </div>

      {/* Évolution du chiffre d'affaires et répartition par type */}
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <CourbeChiffreAffaires points={stats.cumulParJour} titre={t("revenueTrend")} sousTitre={t("revenueTrendHint")} />
        <section className="card h-full" aria-labelledby="repartition-type-titre" data-repartition-type>
          <div className="card-body flex flex-col gap-4 p-5">
            <div>
              <h2 id="repartition-type-titre" className="m-0 text-lg font-bold text-page-fg">{t("byType")}</h2>
              <p className="m-0 mt-0.5 text-xs text-page-muted">{t("byTypeHint")}</p>
            </div>
            {totalType === 0 ? (
              <div className="flex min-h-32 items-center justify-center rounded-xl border border-dashed border-card-border px-4 text-center text-sm text-page-muted" data-graphique-vide>{t("noSales")}</div>
            ) : (
              <ul className="m-0 list-none space-y-4 p-0">
                {stats.parType.map((p) => (
                  <li key={p.type} data-type-vente={p.type} data-quantite={p.quantite}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-semibold text-page-fg">{tTypes(p.type)}</span>
                      <span className="text-page-muted tabular-nums"><span className="font-bold text-page-fg">{nombre(p.quantite)}</span> · {montant(p.montant)} · <span dir="ltr">{pct(p.quantite, totalType)}%</span></span>
                    </div>
                    <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[#eef2ee]">
                      <span className="block h-full rounded-full bg-[#22804f]" style={{ width: `${pct(p.quantite, totalType)}%`, minWidth: p.quantite > 0 ? 4 : 0 }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Livres les plus et les moins vendus */}
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <LivresPlusVendus livres={stats.plusVendus.map((l) => ({ nom: l.nom, quantite: l.quantite, montant: l.montant }))}
          sousTitre={stats.quantiteVendue > 0 ? t("topBooksTotal", { n: nombre(stats.quantiteVendue) }) : t("topBooksHint")} />
        <section className="card h-full" aria-labelledby="moins-vendus-titre" data-moins-vendus>
          <div className="card-body flex flex-col gap-4 p-5">
            <div>
              <h2 id="moins-vendus-titre" className="m-0 text-lg font-bold text-page-fg">{t("leastSold")}</h2>
              <p className="m-0 mt-0.5 text-xs text-page-muted">{t("leastSoldHint")}</p>
            </div>
            {stats.moinsVendus.length === 0 ? (
              <div className="flex min-h-32 items-center justify-center rounded-xl border border-dashed border-card-border px-4 text-center text-sm text-page-muted">{t("noBooks")}</div>
            ) : (
              <ol className="m-0 list-none space-y-1 p-0">
                {stats.moinsVendus.slice(0, NOMBRE_MOINS_VENDUS).map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 rounded-lg px-1.5 py-1.5" data-moins-vendu={l.id}>
                    <span className="min-w-0 truncate text-sm font-medium text-page-fg" title={l.nom}><bdi>{l.nom}</bdi></span>
                    {l.quantite === 0
                      ? <span className="shrink-0 rounded-full bg-[#eef2ee] px-2 py-0.5 text-xs font-semibold text-page-muted">{t("noSale")}</span>
                      : <span className="shrink-0 text-sm text-page-muted tabular-nums"><span className="font-bold text-page-fg">{nombre(l.quantite)}</span> · {montant(l.montant)}</span>}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>
      </div>

      {/* État actuel du stock */}
      <section className="card p-5" aria-labelledby="etat-stock-titre" data-etat-stock>
        <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <h2 id="etat-stock-titre" className="m-0 text-lg font-bold text-page-fg">{t("stockStatus")}</h2>
            <p className="m-0 mt-0.5 text-xs text-page-muted">{t("stockStatusHint")}</p>
            {stats.nombreLivres === 0 ? (
              <p className="m-0 mt-4 text-sm text-page-muted">{t("noBooks")}</p>
            ) : (
              <>
                <div className="mt-4 flex h-3 gap-[2px] overflow-hidden rounded-full bg-[#eef2ee]" role="img"
                  aria-label={t("stockStatusAria", { available: nombre(stats.disponibles), low: nombre(stats.stockFaible), out: nombre(stats.enRupture) })}>
                  {etats.filter((e) => e.nombre > 0).map((e) => (
                    <span key={e.cle} className={`h-full ${e.couleur}`} style={{ width: `${(e.nombre / stats.nombreLivres) * 100}%`, minWidth: 6 }} />
                  ))}
                </div>
                <ul className="m-0 mt-4 list-none space-y-2 p-0 text-sm">
                  {etats.map((e) => (
                    <li key={e.cle} className="flex items-center justify-between gap-2" data-etat={e.cle}>
                      <span className="inline-flex items-center gap-2 text-page-muted"><span className={`size-2.5 rounded-sm ${e.couleur}`} aria-hidden="true" />{e.libelle}</span>
                      <span className="font-bold text-page-fg tabular-nums" data-nombre={e.nombre}>{nombre(e.nombre)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <div>
            <h3 className="m-0 flex items-center gap-2 text-sm font-bold text-page-fg">
              <AlertTriangle className="size-4 text-[#b23b31]" aria-hidden="true" />{t("alerts", { n: stats.alertesStock.length, formatted: nombre(stats.alertesStock.length) })}
            </h3>
            {stats.alertesStock.length === 0 ? (
              <p className="m-0 mt-3 text-sm text-page-muted" data-aucune-alerte>{t("noAlerts")}</p>
            ) : (
              <ul className="m-0 mt-3 list-none divide-y divide-[#eef2ee] p-0" data-alertes-stock>
                {stats.alertesStock.slice(0, NOMBRE_ALERTES).map((l) => {
                  const rupture = etatStockEntrepot(l.stock) === "rupture";
                  return (
                    <li key={l.id} className="flex items-center justify-between gap-3 py-2 text-sm" data-alerte={l.id}>
                      <span className="min-w-0 truncate font-medium text-page-fg"><bdi>{l.nom}</bdi></span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${rupture ? "bg-[#c2413a] text-white" : "bg-[#f4b740] text-[#3d2a00]"}`}>
                        {rupture ? t("stockOut") : t("copiesLeft", { count: l.stock, n: nombre(l.stock) })}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {stats.alertesStock.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {stats.enRupture > 0 && (
                  <Link href="/entrepot/livres?stock=rupture" className="btn btn-sm inline-flex items-center gap-1 border-[#f3cfcb] bg-[#fdf0ee] font-semibold text-[#a3302a] no-underline hover:bg-[#fbe4e1]" data-voir-ruptures>
                    {t("viewOut")}<ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
                  </Link>
                )}
                {stats.stockFaible > 0 && (
                  <Link href="/entrepot/livres?stock=faible" className="btn btn-sm inline-flex items-center gap-1 border-[#f3dfb0] bg-[#fff7e6] font-semibold text-[#7a5200] no-underline hover:bg-[#fff0d1]" data-voir-faibles>
                    {t("viewLow")}<ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </section>
  );
}
