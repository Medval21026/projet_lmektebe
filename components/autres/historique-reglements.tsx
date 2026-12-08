"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Spinner from "react-bootstrap/Spinner";
import { AlertTriangle, Download, ExternalLink, FileText, HandCoins } from "lucide-react";
import { FUSEAU } from "@/lib/livres/rapports-types";
import { nomFichierReglement, type CleErreurReglement, type ResumeReglement } from "@/lib/livres/reglements-types";
import { formaterMontant } from "@/lib/format/montant";
import { EtatVide } from "@/components/ui/etat-vide";
import { lireReglementAction } from "@/app/bibliotheques/actions";
import { urlPdfReglement, useProduirePdfReglement } from "./reglement-bibliotheque";

type Props = { bibliothequeId: number; reglements: ResumeReglement[]; /** Dans la carte d'une bibliothèque (Rapports) : liste seule */ integre?: boolean };

/**
 * Historique des règlements d'une bibliothèque (définitifs, jamais supprimés),
 * du plus récent au plus ancien : période, jours, totaux, et PDF à ouvrir ou
 * télécharger (ou à générer, si son enregistrement avait échoué).
 */
export function HistoriqueReglements({ bibliothequeId, reglements, integre = false }: Props) {
  const t = useTranslations("autres.settlement");
  const format = useFormatter();
  const locale = useLocale();
  const router = useRouter();
  const produirePdf = useProduirePdfReglement();
  const [enCours, setEnCours] = useState<number | null>(null);
  const [erreur, setErreur] = useState<{ id: number; cle: CleErreurReglement } | null>(null);

  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);
  const jour = (iso: string) => format.dateTime(new Date(iso), { day: "2-digit", month: "2-digit", year: "numeric", timeZone: FUSEAU, numberingSystem: "latn" });
  const dateHeure = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short", timeZone: FUSEAU, numberingSystem: "latn" });

  const generer = async (id: number) => {
    if (enCours) return;
    setEnCours(id);
    setErreur(null);
    const r = await lireReglementAction(bibliothequeId, id).catch(() => null);
    const cle = r ? await produirePdf(r) : "notFound";
    setEnCours(null);
    if (cle) setErreur({ id, cle });
    else router.refresh();
  };

  const lien = "inline-flex h-9 items-center gap-1.5 rounded-lg border border-card-border bg-white px-3 text-sm font-medium text-page-fg no-underline hover:bg-[#f2f5f2]";

  if (integre && reglements.length === 0) {
    return <p className="m-0 px-5 py-6 text-center text-sm text-page-muted" data-reglements-vide>{t("historyEmpty")}</p>;
  }
  const liste = (
    <>
      <div className="hidden grid-cols-[minmax(17rem,1.6fr)_repeat(4,minmax(0,1fr))_auto] gap-4 border-b border-card-border bg-[#f6f8f6] px-5 py-3 text-sm font-semibold text-page-muted lg:grid" aria-hidden="true">
        <span>{t("colSettlement")}</span><span>{t("colQuantity")}</span><span>{t("colSales")}</span><span>{t("colCommission")}</span><span>{t("colPart")}</span>
        <span className="w-[13rem] text-end">{t("colActions")}</span>
      </div>
      <ul className="m-0 list-none divide-y divide-card-border p-0" aria-label={t("history")} data-reglements>
        {reglements.map((r) => {
          const nom = nomFichierReglement(r.debut, r.fin);
          return (
            <li key={r.id} data-reglement={r.id}
              className="grid grid-cols-1 items-center gap-x-4 gap-y-2 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(17rem,1.6fr)_repeat(4,minmax(0,1fr))_auto] lg:px-5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="hidden size-11 shrink-0 items-center justify-center rounded-xl bg-[#e8f1eb] text-[#17533a] sm:flex">
                  <FileText className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-[0.95rem] font-bold whitespace-nowrap text-page-fg" data-nom-reglement><bdi dir="ltr">{nom}</bdi></div>
                  <div className="text-sm text-page-muted">
                    {t("period", { start: jour(r.debut), end: jour(r.fin) })} · {t("days", { n: r.jours, formatted: nombre(r.jours) })}
                  </div>
                  <div className="text-xs text-page-muted">{t("settledOn", { date: dateHeure(r.fin) })}</div>
                  <div className="text-xs text-page-muted lg:hidden">
                    {nombre(r.quantite)} · {montant(r.totalVentes)} · {t("colCommission")} {montant(r.commission)} · <span className="font-semibold text-[#7a5200]">{t("colPart")} {montant(r.partBibliotheque)}</span>
                  </div>
                </div>
              </div>
              <span className="hidden whitespace-nowrap text-[0.95rem] font-bold tabular-nums text-page-fg lg:block" data-reglement-quantite>{nombre(r.quantite)}</span>
              <span className="hidden whitespace-nowrap text-[0.95rem] font-bold tabular-nums text-page-fg lg:block" data-reglement-ventes>{montant(r.totalVentes)}</span>
              <span className="hidden whitespace-nowrap text-[0.95rem] font-bold tabular-nums text-[#17533a] lg:block" data-reglement-commission>{montant(r.commission)}</span>
              <span className="hidden whitespace-nowrap text-[0.95rem] font-bold tabular-nums text-[#7a5200] lg:block" data-reglement-part>{montant(r.partBibliotheque)}</span>
              <div className="flex flex-wrap items-center gap-2 lg:w-[13rem] lg:justify-end">
                {r.pdf ? (
                  <>
                    <a href={urlPdfReglement(bibliothequeId, r.id)} target="_blank" rel="noopener" className={lien} data-ouvrir-reglement>
                      <ExternalLink className="size-4" aria-hidden="true" />{t("open")}
                    </a>
                    <a href={urlPdfReglement(bibliothequeId, r.id, true)} className={lien} data-telecharger-reglement>
                      <Download className="size-4" aria-hidden="true" />{t("download")}
                    </a>
                  </>
                ) : (
                  <button type="button" className={lien} onClick={() => generer(r.id)} disabled={enCours !== null} data-generer-pdf-reglement>
                    {enCours === r.id ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <FileText className="size-4" aria-hidden="true" />}
                    {enCours === r.id ? t("generating") : t("generatePdf")}
                  </button>
                )}
                {erreur?.id === r.id && (
                  <span className="inline-flex items-center gap-1 text-xs text-[#a3302a]" role="alert">
                    <AlertTriangle className="size-3.5" aria-hidden="true" />{t(`errors.${erreur.cle}`)}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
  if (integre) return <div data-historique-reglements={bibliothequeId}>{liste}</div>;
  return (
    <section id="historique-reglements" aria-labelledby="reglements-titre" className="scroll-mt-24 space-y-3" data-historique-reglements>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="reglements-titre" className="m-0 text-xl font-bold text-page-fg">{t("history")}</h2>
          <p className="m-0 mt-0.5 text-sm text-page-muted">{t("historyHint")}</p>
        </div>
        {reglements.length > 0 && <span className="text-sm text-page-muted">{t("historyCount", { n: reglements.length, formatted: nombre(reglements.length) })}</span>}
      </div>
      {reglements.length === 0 ? (
        <EtatVide icone={HandCoins} message={t("historyEmpty")} data-reglements-vide />
      ) : (
        <div className="card overflow-hidden">
          {liste}
        </div>
      )}
    </section>
  );
}
