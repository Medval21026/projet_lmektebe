"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Spinner from "react-bootstrap/Spinner";
import { AlertTriangle, ChevronDown, ChevronRight, Download, ExternalLink, FileText, Printer } from "lucide-react";
import { FUSEAU } from "@/lib/livres/rapports-types";
import { nomFichierReglement, nomReglement, totaliser, type CleErreurReglement, type ResumeReglement } from "@/lib/livres/reglements-types";
import type { BibliothequeAutre } from "@/lib/livres/autres-types";
import { formaterMontant } from "@/lib/format/montant";
import { lireReglementAction } from "@/app/bibliotheques/actions";
import { LogoBibliotheque } from "./bibliotheques-liste";
import { urlPdfReglement, useProduirePdfReglement } from "./reglement-bibliotheque";

type Props = {
  bibliotheque: Pick<BibliothequeAutre, "id" | "nom" | "logoUrl">;
  /** Règlements de la bibliothèque, du plus récent au plus ancien */
  reglements: ResumeReglement[];
};

/** Couleurs de la répartition (mêmes que le graphique « Répartition des ventes ») */
const COULEURS = { commission: "#1b5e3b", bibliotheque: "#c8a858" } as const;

/**
 * Rapports > Bibliothèques : carte d'UNE bibliothèque. En-tête (logo, nom,
 * nombre de règlements, date du dernier), totaux de tous ses règlements
 * (livres vendus, ventes, commission et part avec leur pourcentage), puis
 * l'historique : un PDF par règlement (ouvrir, télécharger, imprimer).
 * La carte se replie avec le bouton chevron.
 */
export function CarteRapportsBibliotheque({ bibliotheque, reglements }: Props) {
  const t = useTranslations("reports.libraries");
  const ts = useTranslations("autres.settlement");
  const format = useFormatter();
  const locale = useLocale();
  const router = useRouter();
  const produirePdf = useProduirePdfReglement();
  const [ouverte, setOuverte] = useState(reglements.length > 0);
  // Historique : le dernier règlement, puis tous avec « Voir tout »
  const [tous, setTous] = useState(false);
  const affiches = tous ? reglements : reglements.slice(0, 1);
  const [enCours, setEnCours] = useState<number | null>(null);
  const [erreur, setErreur] = useState<{ id: number; cle: CleErreurReglement } | null>(null);

  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);
  const pourcent = (n: number) => `${format.number(n, { maximumFractionDigits: 1, numberingSystem: "latn" })}%`;
  const jour = (iso: string) => format.dateTime(new Date(iso), { day: "2-digit", month: "2-digit", year: "numeric", timeZone: FUSEAU, numberingSystem: "latn" });

  const totaux = totaliser(reglements.map((r) => ({ quantite: r.quantite, totalVentes: r.totalVentes, commission: r.commission, partBibliotheque: r.partBibliotheque })));
  const partCommission = totaux.totalVentes > 0 ? Math.round((totaux.commission / totaux.totalVentes) * 1000) / 10 : 0;
  const partBibliotheque = totaux.totalVentes > 0 ? Math.round((100 - partCommission) * 10) / 10 : 0;
  const idContenu = `carte-bibliotheque-${bibliotheque.id}-contenu`;

  const generer = async (id: number) => {
    if (enCours) return;
    setEnCours(id);
    setErreur(null);
    const r = await lireReglementAction(bibliotheque.id, id).catch(() => null);
    const cle = r ? await produirePdf(r) : "notFound";
    setEnCours(null);
    if (cle) setErreur({ id, cle });
    else router.refresh();
  };

  // Impression : le PDF (servi par l'application) dans un cadre invisible, puis la boîte d'impression
  const imprimer = (id: number) => {
    document.getElementById("cadre-impression-reglement")?.remove();
    const cadre = document.createElement("iframe");
    cadre.id = "cadre-impression-reglement";
    cadre.style.cssText = "position:fixed;width:0;height:0;border:0;inset-inline-start:-9999px";
    cadre.src = urlPdfReglement(bibliotheque.id, id);
    cadre.onload = () => { try { cadre.contentWindow?.focus(); cadre.contentWindow?.print(); } catch { window.open(cadre.src, "_blank", "noopener"); } };
    document.body.appendChild(cadre);
  };

  const bouton = "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-card-border bg-white px-3 text-sm font-semibold text-page-fg no-underline transition-colors hover:bg-[#f2f5f2]";

  const Total = ({ libelle, valeur, unite, attribut }: { libelle: string; valeur: string; unite?: boolean; attribut: string }) => {
    // « 1806050 أ ج » : nombre en grand, unité en petit
    const [chiffre, ...reste] = valeur.split(" ");
    return (
      <div className="px-5 py-4" data-total={attribut}>
        <p className="m-0 text-xs text-page-muted">{libelle}</p>
        <p className="m-0 mt-1.5 whitespace-nowrap text-xl font-bold tabular-nums text-page-fg" data-valeur>
          {unite ? <>{chiffre} <span className="text-xs font-medium text-page-muted">{reste.join(" ")}</span></> : valeur}
        </p>
      </div>
    );
  };

  return (
    <article id={`bibliotheque-${bibliotheque.id}`} className="card scroll-mt-24 overflow-hidden" aria-labelledby={`bibliotheque-${bibliotheque.id}-nom`} data-carte-rapports-bibliotheque={bibliotheque.id}>
      {/* En-tête : logo, nom, nombre de règlements et dernier règlement ; ouvrir la bibliothèque ; replier */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <LogoBibliotheque bibliotheque={bibliotheque} taille="size-12" />
          <div className="min-w-0">
            <h3 id={`bibliotheque-${bibliotheque.id}-nom`} className="m-0 truncate text-lg font-bold text-page-fg"><bdi>{bibliotheque.nom}</bdi></h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-[#eef2ee] px-2.5 py-0.5 text-xs font-semibold text-page-muted" data-nombre-reglements={reglements.length}>
                {t("count", { n: reglements.length, formatted: nombre(reglements.length) })}
              </span>
              {reglements[0] && (
                <span className="rounded-full bg-[#e8f1eb] px-2.5 py-0.5 text-xs font-semibold text-[#17533a]" data-dernier-reglement>
                  {t("lastSettlement", { date: jour(reglements[0].fin) })}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link href={`/bibliotheques/${bibliotheque.id}`} className={bouton} data-ouvrir-bibliotheque>
            {t("openLibrary")}<ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
          </Link>
          <button type="button" className={`${bouton} w-10 px-0`} onClick={() => setOuverte(!ouverte)} aria-expanded={ouverte} aria-controls={idContenu}
            aria-label={ouverte ? t("collapse") : t("expand")} title={ouverte ? t("collapse") : t("expand")} data-replier-carte>
            <ChevronDown className={`size-4 transition-transform ${ouverte ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div id={idContenu} hidden={!ouverte}>
        {reglements.length === 0 ? (
          <p className="m-0 border-t border-card-border px-5 py-6 text-center text-sm text-page-muted" data-reglements-vide>{ts("historyEmpty")}</p>
        ) : (
          <>
            {/* Totaux de tous les règlements de la bibliothèque */}
            <div className="grid grid-cols-2 divide-card-border border-y border-card-border bg-[#fafbfa] lg:grid-cols-4 lg:divide-x rtl:lg:divide-x-reverse" data-totaux-bibliotheque>
              <Total libelle={t("booksSold")} valeur={nombre(totaux.quantite)} attribut="quantite" />
              <Total libelle={t("totalSales")} valeur={montant(totaux.totalVentes)} unite attribut="ventes" />
              <Total libelle={t("commissionPct", { pct: pourcent(partCommission) })} valeur={montant(totaux.commission)} unite attribut="commission" />
              <Total libelle={t("partPct", { pct: pourcent(partBibliotheque) })} valeur={montant(totaux.partBibliotheque)} unite attribut="part" />
            </div>

            {/* Historique des règlements */}
            <div className="space-y-3 px-5 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h4 className="m-0 text-sm font-bold text-page-fg">{t("history")}</h4>
                <p className="m-0 text-xs text-page-muted">{t("historyHint")}</p>
              </div>
              <ul className="m-0 list-none space-y-2.5 p-0" aria-label={t("history")} data-reglements>
                {affiches.map((r) => {
                  const nom = nomReglement(r.debut, r.fin);
                  // Jours couverts, bornes comprises : du 08/12 au 08/12 = 1 jour
                  const jours = r.jours + 1;
                  const pctCommission = r.totalVentes > 0 ? (r.commission / r.totalVentes) * 100 : 0;
                  return (
                    <li key={r.id} data-reglement={r.id}
                      className="grid grid-cols-1 items-center gap-x-5 gap-y-3 rounded-xl border border-card-border bg-white p-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(10rem,15rem)_auto]">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="relative flex size-11 shrink-0 items-center justify-center rounded-lg border border-card-border bg-[#fdf3f2]" aria-hidden="true">
                          <FileText className="size-5 text-[#b23b31]/40" />
                          <span className="absolute bottom-1 rounded bg-[#b23b31] px-1 text-[0.6rem] font-bold leading-4 text-white">PDF</span>
                        </span>
                        <div className="min-w-0">
                          {/* Début puis fin, de gauche à droite (éléments séparés : l'ordre ne dépend pas du sens arabe) */}
                          <div className="flex" data-nom-reglement={nom}>
                            <span dir="ltr" className="inline-flex items-center gap-1.5 whitespace-nowrap text-[0.95rem] font-bold tabular-nums text-page-fg" style={{ direction: "ltr" }}>
                              <span data-debut-reglement>{nom.slice(0, 10)}</span><span aria-hidden="true">-</span><span data-fin-reglement>{nom.slice(-10)}</span>
                            </span>
                          </div>
                          {/* Seulement la date de début, la date de fin (le nom) et le nombre de jours */}
                          <div className="text-xs text-page-muted" data-jours-reglement={jours}>{ts("days", { n: jours, formatted: nombre(jours) })}</div>
                        </div>
                      </div>

                      {/* Répartition commission / bibliothèque (valeurs écrites : la couleur n'est jamais seule) */}
                      <div className="min-w-0" data-repartition-reglement>
                        <div className="flex h-2 overflow-hidden rounded-full bg-[#e6ebe6]" role="img"
                          aria-label={`${t("barCommission")} ${montant(r.commission)} · ${t("barLibrary")} ${montant(r.partBibliotheque)}`}>
                          <span className="h-full" style={{ width: `${pctCommission}%`, background: COULEURS.commission }} />
                          <span className="h-full flex-1" style={{ background: COULEURS.bibliotheque, marginInlineStart: r.commission > 0 && r.partBibliotheque > 0 ? 2 : 0 }} />
                        </div>
                        <div className="mt-1.5 flex justify-between gap-2 text-[0.7rem] tabular-nums text-page-muted">
                          <span data-reglement-commission><span className="inline-block size-2 rounded-full align-middle" style={{ background: COULEURS.commission }} /> {t("barCommission")} {montant(r.commission)}</span>
                          <span data-reglement-part><span className="inline-block size-2 rounded-full align-middle" style={{ background: COULEURS.bibliotheque }} /> {t("barLibrary")} {montant(r.partBibliotheque)}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                        {r.pdf ? (
                          <>
                            <a href={urlPdfReglement(bibliotheque.id, r.id)} target="_blank" rel="noopener"
                              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1b5e3b] px-3.5 text-sm font-semibold text-white no-underline hover:bg-[#17533a]" data-ouvrir-reglement>
                              <ExternalLink className="size-4" aria-hidden="true" />{t("open")}
                            </a>
                            <a href={urlPdfReglement(bibliotheque.id, r.id, true)} download={nomFichierReglement(r.debut, r.fin)} className={bouton} data-telecharger-reglement>
                              <Download className="size-4" aria-hidden="true" />{t("download")}
                            </a>
                            <button type="button" className={`${bouton} w-10 px-0`} onClick={() => imprimer(r.id)} aria-label={t("print")} title={t("print")} data-imprimer-reglement>
                              <Printer className="size-4" aria-hidden="true" />
                            </button>
                          </>
                        ) : (
                          <button type="button" className={bouton} onClick={() => generer(r.id)} disabled={enCours !== null} data-generer-pdf-reglement>
                            {enCours === r.id ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <FileText className="size-4" aria-hidden="true" />}
                            {enCours === r.id ? ts("generating") : ts("generatePdf")}
                          </button>
                        )}
                        {erreur?.id === r.id && (
                          <span className="inline-flex items-center gap-1 text-xs text-[#a3302a]" role="alert">
                            <AlertTriangle className="size-3.5" aria-hidden="true" />{ts(`errors.${erreur.cle}`)}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {reglements.length > 1 && (
                <div className="flex justify-center">
                  <button type="button" className={bouton} onClick={() => setTous(!tous)} aria-expanded={tous} data-voir-tout-reglements={reglements.length}>
                    {tous ? t("showLess") : t("showAll", { n: reglements.length, formatted: nombre(reglements.length) })}
                    <ChevronDown className={`size-4 transition-transform ${tous ? "rotate-180" : ""}`} aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </article>
  );
}
