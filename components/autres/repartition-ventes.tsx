"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";

type Props = { commission: number; bibliotheque: number };

const RAYON = 52, EPAISSEUR = 18, CIRC = 2 * Math.PI * RAYON;
const COULEURS = { commission: "#22804f", bibliotheque: "#c8a858" } as const;

/**
 * Répartition des ventes d'une bibliothèque : commission de DAR AL-TAYSIR et
 * montant revenant à la bibliothèque (anneau, total au centre, légende avec
 * montants et pourcentages : l'identité ne repose jamais sur la couleur seule).
 */
export function RepartitionVentes({ commission, bibliotheque }: Props) {
  const t = useTranslations("autres.charts");
  const format = useFormatter();
  const [actif, setActif] = useState<"commission" | "bibliotheque" | null>(null);
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", minimumFractionDigits: 0, maximumFractionDigits: 2, numberingSystem: "latn" });
  const total = commission + bibliotheque;
  const parts = [
    { cle: "commission" as const, valeur: commission, libelle: t("commission") },
    { cle: "bibliotheque" as const, valeur: bibliotheque, libelle: t("library") },
  ];
  const pct = (v: number) => (total > 0 ? Math.round((v / total) * 1000) / 10 : 0);
  // Écart de 2 px entre les segments (surface), seulement s'il y en a deux
  const ecart = commission > 0 && bibliotheque > 0 ? 2 : 0;
  let debut = 0;

  return (
    <section className="card h-full" aria-labelledby="repartition-titre" data-repartition>
      <div className="card-body space-y-3 p-4">
        <div>
          <h2 id="repartition-titre" className="m-0 text-base font-semibold text-page-fg">{t("splitTitle")}</h2>
          <p className="m-0 mt-0.5 text-xs text-page-muted">{t("splitSubtitle")}</p>
        </div>
        {total <= 0 ? (
          <p className="m-0 py-8 text-center text-sm text-page-muted" data-repartition-vide>{t("noSales")}</p>
        ) : (
          <div className="flex flex-wrap items-center gap-5">
            <svg viewBox="0 0 140 140" className="size-36 shrink-0 -rotate-90" role="img" aria-label={t("splitAria", { commission: montant(commission), library: montant(bibliotheque) })}>
              <circle cx="70" cy="70" r={RAYON} fill="none" stroke="#eef2ee" strokeWidth={EPAISSEUR} />
              {parts.map((p) => {
                const longueur = (p.valeur / total) * CIRC;
                const trait = Math.max(longueur - ecart, 0);
                const el = (
                  <circle key={p.cle} cx="70" cy="70" r={RAYON} fill="none" stroke={COULEURS[p.cle]}
                    strokeWidth={actif === p.cle ? EPAISSEUR + 4 : EPAISSEUR} strokeDasharray={`${trait} ${CIRC - trait}`} strokeDashoffset={-debut}
                    onMouseEnter={() => setActif(p.cle)} onMouseLeave={() => setActif(null)} className="cursor-default transition-[stroke-width]" data-segment={p.cle}>
                    <title>{`${p.libelle} : ${montant(p.valeur)} (${pct(p.valeur)} %)`}</title>
                  </circle>
                );
                debut += longueur;
                return el;
              })}
              <text x="70" y="66" textAnchor="middle" className="fill-[#5e6e64] text-[9px]" transform="rotate(90 70 70)">{t("total")}</text>
              <text x="70" y="82" textAnchor="middle" className="fill-[#12241a] text-[13px] font-bold" transform="rotate(90 70 70)">{montant(total)}</text>
            </svg>
            <ul className="m-0 min-w-0 flex-1 list-none space-y-2 p-0 text-sm">
              {parts.map((p) => (
                <li key={p.cle} className={`flex items-center gap-2 rounded-md px-2 py-1 ${actif === p.cle ? "bg-[#f2f5f2]" : ""}`}
                  onMouseEnter={() => setActif(p.cle)} onMouseLeave={() => setActif(null)} data-legende={p.cle}>
                  <span className="size-3 shrink-0 rounded-sm" style={{ background: COULEURS[p.cle] }} aria-hidden="true" />
                  <span className="min-w-0 flex-1 text-page-fg">{p.libelle}</span>
                  <span className="font-semibold text-page-fg tabular-nums">{montant(p.valeur)}</span>
                  <span className="w-12 text-end text-xs text-page-muted tabular-nums">{pct(p.valeur)} %</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
