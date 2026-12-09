"use client";

import { useState } from "react";
import { useFormatter, useTranslations, useLocale } from "next-intl";
import { Plus } from "lucide-react";
import type { LivreVendu } from "@/lib/livres/plus-vendus-types";
import { formaterMontant } from "@/lib/format/montant";

const NOMBRE_INITIAL = 5;
/** Barre du 1er livre (vert de l'application, contraste ≥ 3:1 sur blanc), les suivantes plus claires */
const COULEUR_PREMIER = "#22804f";
const COULEUR_SUIVANTS = "#6a9f80";

/**
 * « Livres les plus vendus » depuis le début (maquette) : rang, nom, barre sur
 * piste grise, quantité et part des exemplaires vendus ; 5 livres, puis
 * « Voir tout » ou la ligne de résumé pour les autres. Survol ou focus clavier :
 * infobulle (quantité et montant). En arabe, les barres partent de la droite.
 */
export function LivresPlusVendus({ livres, periode = false, sousTitre }: {
  livres: LivreVendu[];
  /** Ventes de la période en cours (bibliothèque : depuis le dernier règlement) */
  periode?: boolean;
  /** Sous-titre imposé (Entrepôt : période choisie) ; sinon le texte par défaut */
  sousTitre?: string;
}) {
  const t = useTranslations("librairie.topBooks");
  const format = useFormatter();
  const locale = useLocale();
  const [actif, setActif] = useState<number | null>(null);
  const [tous, setTous] = useState(false);
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);

  const affiches = tous ? livres : livres.slice(0, NOMBRE_INITIAL);
  const max = Math.max(1, ...livres.map((l) => l.quantite));
  const total = livres.reduce((s, l) => s + l.quantite, 0);
  const autres = livres.slice(NOMBRE_INITIAL);
  const part = (q: number) => (total > 0 ? Math.round((q / total) * 100) : 0);

  return (
    <section className="card h-full" aria-labelledby="plus-vendus-titre" data-livres-plus-vendus>
      <div className="card-body flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="plus-vendus-titre" className="m-0 text-lg font-bold text-page-fg">{t("title")}</h2>
            <p className="m-0 mt-0.5 text-xs text-page-muted">{sousTitre ?? (total > 0 ? t(periode ? "subtitleTotalPeriod" : "subtitleTotal", { n: nombre(total) }) : t(periode ? "subtitlePeriod" : "subtitle"))}</p>
          </div>
          {livres.length > NOMBRE_INITIAL && (
            <button type="button" className="shrink-0 border-0 bg-transparent p-0 text-xs font-semibold text-[#17533a] hover:underline" onClick={() => setTous(!tous)}
              aria-expanded={tous} data-voir-tout>
              {tous ? t("showLess") : t("showAll", { n: nombre(livres.length) })}
            </button>
          )}
        </div>

        {livres.length === 0 ? (
          <div className="flex min-h-32 items-center justify-center rounded-xl border border-dashed border-card-border px-4 text-center text-sm text-page-muted" data-aucune-vente>
            {t("empty")}
          </div>
        ) : (
          <ol className="m-0 list-none space-y-1 p-0">
            {affiches.map((l, i) => (
              <li key={`${l.nom}-${i}`} tabIndex={0} aria-label={`${l.nom} : ${t("tooltip", { n: nombre(l.quantite), amount: montant(l.montant) })}`}
                className={`relative grid grid-cols-[1.75rem_minmax(0,7rem)_1fr_2.25rem_2.25rem] items-center gap-2.5 rounded-lg px-1.5 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-[#22804f]/40 sm:grid-cols-[1.75rem_minmax(0,10rem)_1fr_2.5rem_2.5rem] sm:gap-3 ${actif === i ? "bg-[#f2f5f2]" : ""}`}
                onPointerEnter={() => setActif(i)} onPointerLeave={() => setActif(null)} onFocus={() => setActif(i)} onBlur={() => setActif(null)}
                data-livre-classe={i}>
                <span className={`flex size-7 items-center justify-center rounded-lg text-xs font-bold tabular-nums ${i === 0 ? "bg-[#e9c46a] text-[#3d2a00]" : "bg-[#eef2ee] text-page-muted"}`} aria-hidden="true">{nombre(i + 1)}</span>
                <span className="truncate text-sm font-medium text-page-fg" title={l.nom}><bdi>{l.nom}</bdi></span>
                <span className="h-2.5 overflow-hidden rounded-full bg-[#eef2ee]">
                  <span className="block h-full rounded-full" style={{ width: `${(l.quantite / max) * 100}%`, minWidth: 4, backgroundColor: i === 0 ? COULEUR_PREMIER : COULEUR_SUIVANTS }} data-quantite={l.quantite} />
                </span>
                <span className="text-sm font-bold text-page-fg tabular-nums" data-valeur-livre>{nombre(l.quantite)}</span>
                <span className="text-xs text-page-muted tabular-nums" dir="ltr">{part(l.quantite)}%</span>
                {actif === i && (
                  <div role="tooltip" className="pointer-events-none absolute bottom-full end-0 z-10 mb-1 w-max max-w-64 rounded-lg border border-card-border bg-white px-3 py-2 text-xs shadow-lg" data-infobulle>
                    <p className="m-0 mb-1 font-medium text-page-muted"><bdi>{l.nom}</bdi></p>
                    <p className="m-0 whitespace-nowrap"><span className="font-semibold text-page-fg tabular-nums">{nombre(l.quantite)}</span> <span className="text-page-muted">{t("copies")}</span></p>
                    <p className="m-0 whitespace-nowrap"><span className="font-semibold text-page-fg tabular-nums">{montant(l.montant)}</span> <span className="text-page-muted">{t("amount")}</span></p>
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}

        {autres.length > 0 && (
          <button type="button" className="inline-flex items-center gap-1.5 self-start border-0 bg-transparent p-0 text-xs text-page-muted hover:text-page-fg" onClick={() => setTous(!tous)}
            aria-expanded={tous} aria-label={tous ? t("showLess") : t("showMoreLabel", { n: nombre(autres.length) })} data-tous-les-livres>
            {tous ? t("showLess") : (
              <>
                <Plus className="size-3.5" aria-hidden="true" />
                {t("othersSummary", { n: autres.length, formatted: nombre(autres.length), copies: nombre(autres.reduce((s, l) => s + l.quantite, 0)) })}
              </>
            )}
          </button>
        )}
      </div>
    </section>
  );
}
