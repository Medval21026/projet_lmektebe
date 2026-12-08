import Link from "next/link";
import { getFormatter, getTranslations, getLocale } from "next-intl/server";
import { FileChartColumn, Library, Store, Warehouse, type LucideIcon } from "lucide-react";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { ActionsRapport } from "@/components/livres/rapports/actions-rapport";
import { GenerateurRapport } from "@/components/livres/rapports/generateur-rapport";
import { listerRapports } from "@/lib/livres/rapports";
import { FUSEAU, nomFichierRapport, periodeDuMois, type DocumentRapport } from "@/lib/livres/rapports-types";
import { PageHeader } from "@/components/ui/page-header";
import { EtatVide } from "@/components/ui/etat-vide";
import { enregistrerRapportVentes, preparerEnvoiRapportVentes, preparerRapportVentes, supprimerRapportVentes } from "./actions";
import { formaterMontant } from "@/lib/format/montant";
import { HistoriqueReglements } from "@/components/autres/historique-reglements";
import { LogoBibliotheque } from "@/components/autres/bibliotheques-liste";
import { listerBibliothequesAutres } from "@/lib/livres/autres";
import { listerReglementsParBibliotheque } from "@/lib/livres/reglements";
import { ChevronRight } from "lucide-react";

export const generateMetadata = () => sectionMetadata("reports");

type Props = { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

/** Options de la rubrique : la bibliothèque, les autres bibliothèques, l'entrepôt. */
const SOURCES = ["librairie", "autres", "entrepot"] as const;
type Source = (typeof SOURCES)[number];
const NAV_SOURCE = { librairie: "bookstore", autres: "otherLibraries", entrepot: "warehouse" } as const;
const ICONES_SOURCE: Record<Source, LucideIcon> = { librairie: Store, autres: Library, entrepot: Warehouse };

/**
 * Rapports de Ma librairie : génération d'un rapport PDF pour un mois ou une
 * période, et liste des rapports déjà générés (« 2026-11-01 - 2026-11-30.pdf »),
 * conservés d'un mois à l'autre, supprimables (x). Les ventes ne sont jamais remises à zéro.
 */
export default async function RapportsPage({ searchParams }: Props) {
  const { source: brute } = await searchParams;
  const source: Source = SOURCES.includes(brute as Source) ? (brute as Source) : "librairie";
  const tn = await getTranslations("nav");
  const tp = await getTranslations("pages");
  const t = await getTranslations("reports");

  // Trois options : la bibliothèque (rapports existants), les autres bibliothèques et l'entrepôt
  const options = (
    <nav aria-label={t("sources.label")} className="min-w-0 max-w-full" data-sources-rapports>
      <ul className="m-0 flex list-none gap-2 overflow-x-auto p-0 scrollbar-none">
        {SOURCES.map((s) => {
          const actif = s === source;
          const Icone = ICONES_SOURCE[s];
          return (
            <li key={s} className="shrink-0">
              <Link href={s === "librairie" ? "/rapports" : `/rapports?source=${s}`} scroll={false} aria-current={actif ? "page" : undefined} data-source-rapport={s}
                className={`inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-xl border px-4 text-sm font-semibold no-underline transition-colors ${actif ? "border-[#1b5e3b] bg-[#1b5e3b] text-white" : "border-card-border bg-white text-page-fg hover:bg-[#f2f5f2]"}`}>
                <Icone className="size-4" aria-hidden="true" />
                {tn(NAV_SOURCE[s])}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );

  // Bibliothèques : une carte par bibliothèque, avec ses rapports de règlement (PDF)
  if (source === "autres") {
    let donnees;
    try {
      const [bibliotheques, reglements] = await Promise.all([listerBibliothequesAutres(), listerReglementsParBibliotheque()]);
      donnees = { bibliotheques, reglements };
    } catch (e) {
      console.error("Chargement des rapports des bibliothèques :", e);
      return <ErreurChargement />;
    }
    const tb = await getTranslations("reports.libraries");
    const formatB = await getFormatter();
    const nombreB = (n: number) => formatB.number(n, { numberingSystem: "latn" });
    // Bibliothèques ayant des règlements d'abord (la plus récente en tête), puis les autres par nom
    const dernier = (id: number) => donnees.reglements.get(id)?.[0]?.fin ?? "";
    const triees = [...donnees.bibliotheques].sort((a, b) => dernier(b.id).localeCompare(dernier(a.id)) || a.nom.localeCompare(b.nom));
    return (
      <div className="space-y-7">
        <PageHeader titre={tn("reports")} description={tp("reports")} />
        {options}
        <section aria-labelledby="rapports-bibliotheques-titre" className="space-y-4" data-rapports-bibliotheques>
          <div>
            <h2 id="rapports-bibliotheques-titre" className="m-0 text-xl font-bold text-page-fg">{tb("title")}</h2>
            <p className="m-0 mt-1 text-sm text-page-muted">{tb("hint")}</p>
          </div>
          {triees.length === 0 ? (
            <EtatVide icone={Library} message={tb("empty")} data-rapports-bibliotheques-vide />
          ) : triees.map((b) => {
            const reglements = donnees.reglements.get(b.id) ?? [];
            return (
              <article key={b.id} id={`bibliotheque-${b.id}`} className="card scroll-mt-24 overflow-hidden" aria-labelledby={`bibliotheque-${b.id}-nom`} data-carte-rapports-bibliotheque={b.id}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-card-border px-5 py-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <LogoBibliotheque bibliotheque={b} taille="size-12" />
                    <div className="min-w-0">
                      <h3 id={`bibliotheque-${b.id}-nom`} className="m-0 truncate text-lg font-bold text-page-fg"><bdi>{b.nom}</bdi></h3>
                      <p className="m-0 text-sm text-page-muted" data-nombre-reglements={reglements.length}>{tb("count", { n: reglements.length, formatted: nombreB(reglements.length) })}</p>
                    </div>
                  </div>
                  <Link href={`/bibliotheques/${b.id}`} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-card-border bg-white px-3 text-sm font-semibold text-page-fg no-underline hover:bg-[#f2f5f2]" data-ouvrir-bibliotheque>
                    {tb("openLibrary")}<ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
                  </Link>
                </div>
                <HistoriqueReglements bibliothequeId={b.id} reglements={reglements} integre />
              </article>
            );
          })}
        </section>
      </div>
    );
  }

  if (source !== "librairie") {
    return (
      <div className="space-y-7">
        <PageHeader titre={tn("reports")} description={tp("reports")} />
        {options}
        <EtatVide icone={ICONES_SOURCE[source]} message={t("sources.comingSoon", { source: tn(NAV_SOURCE[source]) })} data-rapports-a-venir={source} />
      </div>
    );
  }

  let rapports: DocumentRapport[];
  try {
    rapports = await listerRapports();
  } catch (e) {
    console.error("Chargement des rapports :", e);
    return <ErreurChargement />;
  }
  const format = await getFormatter();
  const locale = await getLocale();
  const montant = (n: number) => formaterMontant(n, locale);
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });

  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short", timeZone: FUSEAU, numberingSystem: "latn" });
  const jour = (j: string) => format.dateTime(new Date(`${j}T00:00:00Z`), { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC", numberingSystem: "latn" });
  // Libellé de la période : « décembre 2026 » pour un mois entier, sinon « Du … au … »
  const periode = (debut: string, fin: string) => {
    const mois = periodeDuMois(Number(debut.slice(0, 4)), Number(debut.slice(5, 7)));
    return mois.debut === debut && mois.fin === fin
      ? format.dateTime(new Date(`${debut}T00:00:00Z`), { month: "long", year: "numeric", timeZone: "UTC", numberingSystem: "latn" })
      : t("periodPreview", { start: jour(debut), end: jour(fin) });
  };

  return (
    <div className="space-y-7">
      <PageHeader titre={tn("reports")} description={tp("reports")} />
      {options}

      <GenerateurRapport preparer={preparerRapportVentes} preparerEnvoi={preparerEnvoiRapportVentes} enregistrer={enregistrerRapportVentes} />

      <section aria-labelledby="rapports-titre" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="rapports-titre" className="m-0 text-xl font-bold text-page-fg">{t("listTitle")}</h2>
          {rapports.length > 0 && <span className="text-sm text-page-muted">{t("reportsCount", { n: rapports.length, formatted: nombre(rapports.length) })}</span>}
        </div>
        {rapports.length === 0 ? (
          <EtatVide icone={FileChartColumn} message={t("empty")} data-rapports-vide />
        ) : (
          <div className="card overflow-hidden">
            <div className="hidden grid-cols-[minmax(18rem,1.6fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1.1fr)_auto] gap-4 border-b border-card-border bg-[#f6f8f6] px-5 py-3 text-sm font-semibold text-page-muted lg:grid" aria-hidden="true">
              <span>{t("colReport")}</span><span>{t("colSales")}</span><span>{t("colBooks")}</span><span>{t("colCreated")}</span><span className="w-[12.5rem] text-end">{t("colActions")}</span>
            </div>
            <ul className="m-0 list-none divide-y divide-card-border p-0" aria-label={t("listTitle")} data-rapports>
              {rapports.map((r) => {
                const nom = nomFichierRapport(r.debut, r.fin);
                return (
                  <li key={r.id} className="grid grid-cols-1 items-center sm:grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 px-4 py-4 lg:grid-cols-[minmax(18rem,1.6fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1.1fr)_auto] lg:px-5" data-rapport={r.id}>
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="hidden size-11 shrink-0 items-center justify-center rounded-xl bg-[#e8f1eb] text-[#17533a] sm:flex">
                        <FileChartColumn className="size-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        {/* Nom complet, sur une ligne, jamais tronqué */}
                        <div className="text-[0.95rem] font-bold whitespace-nowrap text-page-fg" data-nom-rapport><bdi dir="ltr">{nom}</bdi></div>
                        <div className="text-sm text-page-muted">{periode(r.debut, r.fin)}</div>
                        <div className="text-xs text-page-muted lg:hidden" data-infos-rapport>
                          {montant(r.chiffreAffaires)} · {t("booksCount", { n: r.quantite, formatted: nombre(r.quantite) })} · {t("generatedOn", { date: date(r.dateGeneration) })}
                        </div>
                      </div>
                    </div>
                    <span className="hidden text-[0.95rem] font-bold text-[#17533a] tabular-nums lg:block">{montant(r.chiffreAffaires)}</span>
                    <span className="hidden text-sm text-page-muted lg:block"><span className="text-[0.95rem] font-bold text-page-fg tabular-nums">{nombre(r.quantite)}</span> {t("booksUnit", { n: r.quantite })}</span>
                    <span className="hidden text-sm text-page-muted lg:block">{date(r.dateGeneration)}</span>
                    <ActionsRapport id={r.id} nom={nom} supprimer={supprimerRapportVentes} />
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
