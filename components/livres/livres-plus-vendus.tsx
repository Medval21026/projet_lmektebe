"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { LivreVendu } from "@/lib/livres/plus-vendus-types";

const NOMBRE_INITIAL = 5;
/** Couleur des barres (vert de l'application, contraste ≥ 3:1 sur blanc) */
const COULEUR = "#22804f";

/**
 * « Livres les plus vendus » depuis le début : 5 livres, « + » pour les autres ;
 * barres horizontales classées, quantité au
 * bout de chaque barre ; survol ou focus clavier = infobulle (quantité et montant).
 * Le sens suit la langue (en arabe, les barres partent de la droite).
 */
export function LivresPlusVendus({ livres }: { livres: LivreVendu[] }) {
  const t = useTranslations("librairie.topBooks");
  const format = useFormatter();
  const [actif, setActif] = useState<number | null>(null);
  const [tous, setTous] = useState(false);
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", minimumFractionDigits: 0, maximumFractionDigits: 2, numberingSystem: "latn" });

  const affiches = tous ? livres : livres.slice(0, NOMBRE_INITIAL);
  const max = Math.max(1, ...livres.map((l) => l.quantite));

  return (
    <section className="card" aria-labelledby="plus-vendus-titre" data-livres-plus-vendus>
      <div className="card-body flex flex-col gap-4 p-4 sm:p-5">
        <div>
          <h2 id="plus-vendus-titre" className="m-0 text-base font-semibold text-page-fg">{t("title")}</h2>
          <p className="m-0 text-xs text-page-muted">{t("subtitle")}</p>
        </div>

        {livres.length === 0 ? (
          <div className="flex min-h-32 items-center justify-center rounded-lg border border-dashed border-card-border px-4 text-center text-sm text-page-muted" data-aucune-vente>
            {t("empty")}
          </div>
        ) : (
          <ol className="m-0 list-none space-y-2 p-0">
            {affiches.map((l, i) => (
              <li key={`${l.nom}-${i}`} tabIndex={0} aria-label={`${l.nom} : ${t("tooltip", { n: nombre(l.quantite), amount: montant(l.montant) })}`}
                className={`relative grid grid-cols-[minmax(0,8rem)_1fr] items-center gap-3 rounded-md px-1 py-0.5 outline-none focus-visible:ring-2 focus-visible:ring-[#22804f]/40 sm:grid-cols-[minmax(0,11rem)_1fr] ${actif === i ? "bg-[#f1f4f7]" : ""}`}
                onPointerEnter={() => setActif(i)} onPointerLeave={() => setActif(null)} onFocus={() => setActif(i)} onBlur={() => setActif(null)}
                data-livre-classe={i}>
                <span className="truncate text-sm text-page-fg" title={l.nom}><bdi>{l.nom}</bdi></span>
                <span className="flex min-w-0 items-center gap-2">
                  <span className="h-4 rounded-e-[4px]" style={{ width: `${(l.quantite / max) * 85}%`, minWidth: 2, backgroundColor: COULEUR }} data-quantite={l.quantite} />
                  <span className="shrink-0 text-xs font-semibold text-page-fg tabular-nums" data-valeur-livre>{nombre(l.quantite)}</span>
                </span>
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

        {livres.length > NOMBRE_INITIAL && (
          <button type="button" className="btn btn-outline-secondary btn-sm self-start tabular-nums" onClick={() => setTous(!tous)}
            aria-expanded={tous} aria-label={tous ? t("showLess") : t("showMoreLabel", { n: nombre(livres.length - NOMBRE_INITIAL) })} data-tous-les-livres>
            {tous ? t("showLess") : <span dir="ltr">+ {nombre(livres.length - NOMBRE_INITIAL)}</span>}
          </button>
        )}
      </div>
    </section>
  );
}
