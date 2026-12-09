"use client";

import { useState, type PointerEvent } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { formaterMontant } from "@/lib/format/montant";
import type { PointTemps } from "@/lib/livres/entrepot-types";

/*
 * Graphiques des statistiques de l'Entrepôt : une seule série par graphique
 * (le titre la nomme, pas de légende), un seul axe, couleur unique de
 * l'application, grille discrète, infobulle au survol / au clavier, et un
 * tableau des données pour l'accessibilité.
 */

const COULEUR = "#22804f";
const COULEUR_ACTIVE = "#17533a";
const HAUTEUR = "h-48";

type Granularite = "jour" | "mois";

/** Arrondi « joli » du maximum de l'axe (1, 2, 2.5, 5 × 10^n). */
function maxAxe(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function useEtiquettes(granularite: Granularite) {
  const format = useFormatter();
  // Jour court : « JJ/MM » construit à la main (le format arabe ajoute des marques de direction invisibles)
  return (cle: string, long = false) => granularite === "jour"
    ? long
      ? format.dateTime(new Date(`${cle}T12:00:00Z`), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC", numberingSystem: "latn" })
      : `${cle.slice(8, 10)}/${cle.slice(5, 7)}`
    : format.dateTime(new Date(`${cle}-15T12:00:00Z`), { month: long ? "long" : "short", year: "numeric", timeZone: "UTC", numberingSystem: "latn" });
}

/** Tableau des données (repli accessible de chaque graphique). */
function TableDonnees({ lignes, entetes }: { lignes: string[][]; entetes: string[] }) {
  const t = useTranslations("entrepot.stats");
  return (
    <details className="text-xs" data-table-donnees>
      <summary className="cursor-pointer text-page-muted hover:text-page-fg">{t("showData")}</summary>
      <div className="mt-2 max-h-56 overflow-auto rounded-lg border border-card-border">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-[#f7f9f7]">
            <tr>{entetes.map((e, i) => <th key={e} scope="col" className={`px-2 py-1.5 font-medium text-page-muted ${i === 0 ? "text-start" : "text-end"}`}>{e}</th>)}</tr>
          </thead>
          <tbody>
            {lignes.map((l) => (
              <tr key={l[0]} className="border-t border-[#eef2ee]">
                {l.map((c, i) => <td key={i} className={`px-2 py-1 tabular-nums ${i === 0 ? "text-start text-page-fg" : "text-end"}`}>{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/**
 * Histogramme d'une série temporelle (exemplaires vendus par jour ou par mois).
 * Barres fines, extrémité arrondie, 2 px d'écart ; colonne entière survolable.
 */
export function HistogrammeVentes({ points, granularite, titre, sousTitre, id }: { points: PointTemps[]; granularite: Granularite; titre: string; sousTitre: string; id: string }) {
  const t = useTranslations("entrepot.stats");
  const format = useFormatter();
  const locale = useLocale();
  const etiquette = useEtiquettes(granularite);
  const [actif, setActif] = useState<number | null>(null);
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);

  const max = maxAxe(Math.max(0, ...points.map((p) => p.quantite)));
  const graduations = [max, max / 2, 0];
  const pas = Math.max(1, Math.ceil(points.length / 8)); // au plus ~8 étiquettes sous l'axe
  const vide = points.every((p) => p.quantite === 0);
  const p = actif !== null ? points[actif] : null;

  return (
    <section className="card h-full" aria-labelledby={`${id}-titre`} data-graphique={id}>
      <div className="card-body flex flex-col gap-3 p-5">
        <div>
          <h2 id={`${id}-titre`} className="m-0 text-lg font-bold text-page-fg">{titre}</h2>
          <p className="m-0 mt-0.5 text-xs text-page-muted">{sousTitre}</p>
        </div>
        {points.length === 0 || vide ? (
          <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-card-border px-4 text-center text-sm text-page-muted" data-graphique-vide>{t("noSales")}</div>
        ) : (
          <div className="grid grid-cols-[auto_1fr] gap-x-2">
            {/* Axe vertical (exemplaires) */}
            <div className={`relative ${HAUTEUR} w-8 text-end text-[11px] text-page-muted tabular-nums`} aria-hidden="true">
              {graduations.map((g, i) => (
                <span key={i} className="absolute end-0 -translate-y-1/2" style={{ top: `${(i / 2) * 100}%` }}>{nombre(g)}</span>
              ))}
            </div>
            <div className={`relative ${HAUTEUR}`} role="img" aria-label={t("chartAria", { title: titre, n: points.length })}>
              {/* Grille discrète */}
              {graduations.map((_, i) => (
                <span key={i} className={`absolute inset-x-0 border-t ${i === 2 ? "border-[#cfd8d0]" : "border-dashed border-[#e6ebe7]"}`} style={{ top: `${(i / 2) * 100}%` }} aria-hidden="true" />
              ))}
              <div className="absolute inset-0 flex items-end gap-[2px]" onPointerLeave={() => setActif(null)}>
                {points.map((pt, i) => (
                  <div key={pt.cle} className="flex h-full min-w-0 flex-1 items-end justify-center" tabIndex={0}
                    onPointerEnter={() => setActif(i)} onFocus={() => setActif(i)} onBlur={() => setActif(null)}
                    aria-label={`${etiquette(pt.cle, true)} : ${t("tooltipCopies", { n: nombre(pt.quantite) })}, ${montant(pt.montant)}`} data-barre={pt.cle}>
                    <span className="block w-full max-w-10 rounded-t-[4px] transition-colors"
                      style={{ height: pt.quantite > 0 ? `max(${(pt.quantite / max) * 100}%, 3px)` : 0, backgroundColor: actif === i ? COULEUR_ACTIVE : COULEUR }} data-valeur={pt.quantite} />
                  </div>
                ))}
              </div>
              {p && (
                <div role="tooltip" className={`pointer-events-none absolute top-0 z-10 w-max max-w-56 rounded-lg border border-card-border bg-white px-3 py-2 text-xs shadow-lg ${actif! < points.length / 2 ? "end-2" : "start-2"}`} data-infobulle>
                  <p className="m-0 mb-1 font-medium text-page-muted">{etiquette(p.cle, true)}</p>
                  <p className="m-0"><span className="font-semibold text-page-fg tabular-nums">{nombre(p.quantite)}</span> <span className="text-page-muted">{t("copies")}</span></p>
                  <p className="m-0"><span className="font-semibold text-page-fg tabular-nums">{montant(p.montant)}</span></p>
                  <p className="m-0 text-page-muted">{t("salesCount", { n: p.ventes, formatted: nombre(p.ventes) })}</p>
                </div>
              )}
            </div>
            {/* Étiquettes de l'axe horizontal */}
            <span />
            <div className="mt-1 flex gap-[2px] text-[11px] text-page-muted" aria-hidden="true">
              {points.map((pt, i) => (
                <span key={pt.cle} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center" dir={granularite === "jour" ? "ltr" : undefined}>{i % pas === 0 ? etiquette(pt.cle) : ""}</span>
              ))}
            </div>
          </div>
        )}
        {points.length > 0 && !vide && (
          <TableDonnees entetes={[t(granularite === "jour" ? "colDay" : "colMonth"), t("colSales"), t("colCopies"), t("colRevenue")]}
            lignes={points.map((pt) => [etiquette(pt.cle, true), nombre(pt.ventes), nombre(pt.quantite), montant(pt.montant)])} />
        )}
      </div>
    </section>
  );
}

/**
 * Évolution du chiffre d'affaires (cumul jour par jour) : courbe de 2 px, aire
 * légère, réticule et infobulle au survol. En arabe, le temps va de droite à gauche.
 */
export function CourbeChiffreAffaires({ points, titre, sousTitre }: { points: { cle: string; montant: number }[]; titre: string; sousTitre: string }) {
  const t = useTranslations("entrepot.stats");
  const locale = useLocale();
  const etiquette = useEtiquettes("jour");
  const [actif, setActif] = useState<number | null>(null);
  const montant = (n: number) => formaterMontant(n, locale);
  const rtl = locale === "ar";

  const max = maxAxe(Math.max(0, ...points.map((p) => p.montant)));
  const n = points.length;
  const x = (i: number) => (n <= 1 ? 50 : (i / (n - 1)) * 100);
  const y = (v: number) => 100 - (v / max) * 100;
  const trace = points.map((p, i) => `${x(i)},${y(p.montant)}`).join(" ");
  const vide = points.every((p) => p.montant === 0);
  const p = actif !== null ? points[actif] : null;

  const survoler = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    let f = (e.clientX - r.left) / Math.max(1, r.width);
    if (rtl) f = 1 - f;
    setActif(Math.min(n - 1, Math.max(0, Math.round(f * (n - 1)))));
  };
  const position = (i: number) => (rtl ? 100 - x(i) : x(i));

  return (
    <section className="card h-full" aria-labelledby="evolution-ca-titre" data-graphique="evolution-ca">
      <div className="card-body flex flex-col gap-3 p-5">
        <div>
          <h2 id="evolution-ca-titre" className="m-0 text-lg font-bold text-page-fg">{titre}</h2>
          <p className="m-0 mt-0.5 text-xs text-page-muted">{sousTitre}</p>
        </div>
        {n === 0 || vide ? (
          <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-card-border px-4 text-center text-sm text-page-muted" data-graphique-vide>{t("noSales")}</div>
        ) : (
          <>
            <div className="grid grid-cols-[auto_1fr] gap-x-2">
              <div className={`relative ${HAUTEUR} w-20 text-end text-[11px] text-page-muted tabular-nums`} aria-hidden="true">
                {[max, max / 2, 0].map((g, i) => (
                  <span key={i} className="absolute end-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${(i / 2) * 100}%` }}>{montant(g)}</span>
                ))}
              </div>
              <div className={`relative ${HAUTEUR}`} role="img" aria-label={t("revenueAria", { total: montant(points[n - 1].montant) })}
                onPointerMove={survoler} onPointerLeave={() => setActif(null)}>
                {[0, 1, 2].map((i) => (
                  <span key={i} className={`absolute inset-x-0 border-t ${i === 2 ? "border-[#cfd8d0]" : "border-dashed border-[#e6ebe7]"}`} style={{ top: `${(i / 2) * 100}%` }} aria-hidden="true" />
                ))}
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={`absolute inset-0 size-full overflow-visible ${rtl ? "-scale-x-100" : ""}`} aria-hidden="true">
                  <polygon points={`${x(0)},100 ${trace} ${x(n - 1)},100`} fill={COULEUR} fillOpacity={0.1} />
                  <polyline points={trace} fill="none" stroke={COULEUR} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
                </svg>
                {p && (
                  <>
                    <span className="pointer-events-none absolute inset-y-0 w-px bg-[#9aa79f]" style={{ left: `${position(actif!)}%` }} aria-hidden="true" />
                    <span className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white" style={{ left: `${position(actif!)}%`, top: `${y(p.montant)}%`, backgroundColor: COULEUR_ACTIVE }} aria-hidden="true" />
                    <div role="tooltip" className={`pointer-events-none absolute top-0 z-10 w-max max-w-56 rounded-lg border border-card-border bg-white px-3 py-2 text-xs shadow-lg ${actif! < n / 2 ? "end-2" : "start-2"}`} data-infobulle>
                      <p className="m-0 mb-1 font-medium text-page-muted">{etiquette(p.cle, true)}</p>
                      <p className="m-0"><span className="font-semibold text-page-fg tabular-nums">{montant(p.montant)}</span> <span className="text-page-muted">{t("cumulated")}</span></p>
                    </div>
                  </>
                )}
              </div>
              <span />
              <div className="mt-1 flex justify-between text-[11px] text-page-muted tabular-nums" aria-hidden="true">
                <span dir="ltr">{etiquette(points[0].cle)}</span>
                {n > 2 && <span dir="ltr">{etiquette(points[Math.floor((n - 1) / 2)].cle)}</span>}
                {n > 1 && <span dir="ltr">{etiquette(points[n - 1].cle)}</span>}
              </div>
            </div>
            <TableDonnees entetes={[t("colDay"), t("colCumulated")]} lignes={points.map((pt) => [etiquette(pt.cle, true), montant(pt.montant)])} />
          </>
        )}
      </div>
    </section>
  );
}
