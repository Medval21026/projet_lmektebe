import { getFormatter, getTranslations } from "next-intl/server";
import { FileChartColumn } from "lucide-react";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { ActionsRapport } from "@/components/livres/rapports/actions-rapport";
import { GenerateurRapport } from "@/components/livres/rapports/generateur-rapport";
import { listerRapports } from "@/lib/livres/rapports";
import { FUSEAU, nomFichierRapport, periodeDuMois, type DocumentRapport } from "@/lib/livres/rapports-types";
import { PageHeader } from "@/components/ui/page-header";
import { EtatVide } from "@/components/ui/etat-vide";
import { enregistrerRapportVentes, preparerEnvoiRapportVentes, preparerRapportVentes, supprimerRapportVentes } from "./actions";

export const generateMetadata = () => sectionMetadata("reports");

/**
 * Rapports de Ma librairie : génération d'un rapport PDF pour un mois ou une
 * période, et liste des rapports déjà générés (« 2026-11-01 - 2026-11-30.pdf »),
 * conservés d'un mois à l'autre, supprimables (x). Les ventes ne sont jamais remises à zéro.
 */
export default async function RapportsPage() {
  let rapports: DocumentRapport[];
  try {
    rapports = await listerRapports();
  } catch (e) {
    console.error("Chargement des rapports :", e);
    return <ErreurChargement />;
  }
  const t = await getTranslations("reports");
  const format = await getFormatter();
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", minimumFractionDigits: 0, maximumFractionDigits: 2, numberingSystem: "latn" });
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });

  const tn = await getTranslations("nav");
  const tp = await getTranslations("pages");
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
