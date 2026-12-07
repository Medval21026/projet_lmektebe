"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";

/*
 * Graphiques de l'activité du jour, dessinés en HTML/CSS (barres, colonnes) et
 * SVG (anneau), sans bibliothèque : le sens RTL/LTR suit la page (en arabe, les
 * heures se lisent de droite à gauche), les couleurs sont validées (vision des
 * couleurs, contraste) et chaque valeur reste lisible sans survol (légende,
 * étiquettes, tableau « Afficher les données »).
 */

/** Couleurs des séries (palette validée : écarts suffisants pour le daltonisme) */
export const COULEURS = {
  ventes: "#22804f",
  achats: "#6a4ce2",
  normale: "#257de0",
  groupe: "#f47230",
  client: "#00b894",
} as const;

/** Graduations « rondes » de 0 à un maximum ≥ max (4 intervalles environ). */
export function graduations(max: number, intervalles = 4): number[] {
  if (max <= 0) return [0, 1];
  const brut = max / intervalles;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10].map((m) => m * puissance).find((p) => p >= brut)!;
  const pasEntier = puissance < 1 ? Math.max(1, Math.ceil(pas)) : pas;
  const fin = Math.ceil(max / pasEntier) * pasEntier;
  const ticks: number[] = [];
  for (let v = 0; v <= fin + pasEntier / 2; v += pasEntier) ticks.push(Math.round(v * 100) / 100);
  return ticks;
}

/** Carte d'un graphique : titre, sous-titre, légende éventuelle, contenu. */
export function CarteGraphique({ titre, sousTitre, legende, children, className = "", id }: {
  titre: string; sousTitre?: string; legende?: ReactNode; children: ReactNode; className?: string; id: string;
}) {
  return (
    <section className={`card ${className}`} aria-labelledby={`${id}-titre`} data-graphique={id}>
      <div className="card-body flex flex-col gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h2 id={`${id}-titre`} className="m-0 text-base font-semibold text-page-fg">{titre}</h2>
            {sousTitre && <p className="m-0 text-xs text-page-muted">{sousTitre}</p>}
          </div>
          {legende}
        </div>
        {children}
      </div>
    </section>
  );
}

/** Légende : une pastille (forme de la marque) par série. */
export function Legende({ series }: { series: { cle: string; libelle: string; couleur: string }[] }) {
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs text-page-muted" data-legende>
      {series.map((s) => (
        <li key={s.cle} className="flex items-center gap-1.5">
          <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: s.couleur }} aria-hidden="true" />
          {s.libelle}
        </li>
      ))}
    </ul>
  );
}

/** Message d'un graphique sans donnée. */
export function AucuneDonnee({ texte }: { texte: string }) {
  return (
    <div className="flex min-h-40 items-center justify-center rounded-lg border border-dashed border-card-border px-4 text-center text-sm text-page-muted" data-aucune-donnee>
      {texte}
    </div>
  );
}

/** Tableau des valeurs exactes, replié par défaut (accès sans survol). */
export function TableauDonnees({ entetes, lignes }: { entetes: string[]; lignes: (string | ReactNode)[][] }) {
  const t = useTranslations("today");
  return (
    <details className="text-sm" data-tableau-donnees>
      <summary className="cursor-pointer text-xs font-medium text-page-muted hover:text-page-fg">{t("showData")}</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b border-card-border text-page-muted">
              {entetes.map((e, i) => <th key={i} scope="col" className={`px-2 py-1.5 font-medium ${i === 0 ? "text-start" : "text-end"}`}>{e}</th>)}
            </tr>
          </thead>
          <tbody>
            {lignes.map((l, i) => (
              <tr key={i} className="border-b border-card-border/60 last:border-0">
                {l.map((c, j) => <td key={j} className={`px-2 py-1.5 text-page-fg tabular-nums ${j === 0 ? "text-start" : "text-end"}`}>{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** Infobulle : valeurs d'abord (en gras), libellés ensuite ; clé de série en trait. */
function Infobulle({ titre, lignes, position }: { titre: string; lignes: { libelle: string; valeur: string; couleur?: string }[]; position: "debut" | "centre" | "fin" }) {
  const place = position === "debut" ? "start-0" : position === "fin" ? "end-0" : "start-1/2 -translate-x-1/2 rtl:translate-x-1/2";
  return (
    <div role="tooltip" className={`pointer-events-none absolute bottom-full z-10 mb-2 w-max max-w-56 rounded-lg border border-card-border bg-white px-3 py-2 text-xs shadow-lg ${place}`} data-infobulle>
      <p className="m-0 mb-1 font-medium text-page-muted">{titre}</p>
      {lignes.map((l) => (
        <p key={l.libelle} className="m-0 flex items-center gap-2 whitespace-nowrap">
          {l.couleur && <span className="h-0.5 w-3 shrink-0 rounded-full" style={{ backgroundColor: l.couleur }} aria-hidden="true" />}
          <span className="font-semibold text-page-fg tabular-nums">{l.valeur}</span>
          <span className="text-page-muted">{l.libelle}</span>
        </p>
      ))}
    </div>
  );
}

export type SerieHeures = { cle: string; libelle: string; couleur: string; valeurs: number[]; format: (n: number) => string };

/**
 * Colonnes par heure (une ou plusieurs séries groupées, même unité, un seul axe).
 * Chaque heure est une zone de survol/focus entière ; l'infobulle donne toutes les
 * séries de l'heure. `etiquetteMax` : valeur imprimée au sommet de la plus haute colonne.
 */
export function ColonnesHeures({ heures, series, formatAxe, libelleHeure, hauteur = 180, etiquetteMax = false, id }: {
  heures: number[]; series: SerieHeures[]; formatAxe: (n: number) => string; libelleHeure: (h: number) => string;
  hauteur?: number; etiquetteMax?: boolean; id: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...series.flatMap((s) => s.valeurs));
  const ticks = graduations(max);
  const haut = ticks[ticks.length - 1];
  const pct = (v: number) => (v / haut) * 100;
  let indexMax = -1;
  if (etiquetteMax && max > 0) indexMax = series[0].valeurs.indexOf(max);

  return (
    <div className="flex gap-2" data-colonnes={id}>
      {/* Axe des valeurs (côté début de ligne) */}
      <div className="relative shrink-0 text-[10px] text-page-subtle tabular-nums" style={{ height: hauteur }} aria-hidden="true">
        {ticks.map((v) => (
          <span key={v} className="absolute end-0 block translate-y-1/2 whitespace-nowrap leading-none" style={{ bottom: `${pct(v)}%` }}>{formatAxe(v)}</span>
        ))}
        <span className="invisible block whitespace-nowrap">{formatAxe(haut)}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative" style={{ height: hauteur }}>
          {ticks.map((v) => (
            <div key={v} className={`absolute inset-x-0 h-px ${v === 0 ? "bg-[#c9d0da]" : "bg-[#eef0f3]"}`} style={{ bottom: `${pct(v)}%` }} aria-hidden="true" />
          ))}
          <div className="absolute inset-0 flex">
            {heures.map((h, i) => {
              const valeurs = series.map((s) => s.valeurs[i]);
              const position = i < heures.length / 4 ? "debut" : i >= (heures.length * 3) / 4 ? "fin" : "centre";
              const etiquette = series.map((s, j) => `${s.libelle} ${s.format(valeurs[j])}`).join(", ");
              return (
                <div key={h} tabIndex={0} role="img" aria-label={`${libelleHeure(h)} : ${etiquette}`}
                  className={`relative flex flex-1 items-end justify-center gap-0.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-[#22804f]/40 ${active === i ? "bg-[#f1f4f7]" : ""}`}
                  onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
                  data-heure={h}>
                  {series.map((s, j) => (
                    <div key={s.cle} className="relative w-full max-w-6 rounded-t-[4px] transition-opacity" data-barre={s.cle} data-valeur={valeurs[j]}
                      style={{ height: `${pct(valeurs[j])}%`, backgroundColor: s.couleur, opacity: active === null || active === i ? 1 : 0.55 }}>
                      {i === indexMax && j === 0 && (
                        <span className="absolute bottom-full start-1/2 mb-1 -translate-x-1/2 whitespace-nowrap text-[11px] font-semibold text-page-fg rtl:translate-x-1/2" data-etiquette-max>
                          {s.format(valeurs[j])}
                        </span>
                      )}
                    </div>
                  ))}
                  {active === i && <Infobulle titre={libelleHeure(h)} position={position}
                    lignes={series.map((s, j) => ({ libelle: s.libelle, valeur: s.format(valeurs[j]), couleur: series.length > 1 ? s.couleur : undefined }))} />}
                </div>
              );
            })}
          </div>
        </div>
        {/* Axe des heures : une étiquette sur deux sur petit écran */}
        <div className="mt-1.5 flex text-[10px] text-page-subtle tabular-nums" aria-hidden="true">
          {heures.map((h, i) => (
            <span key={h} className={`flex-1 text-center ${i % 2 === 1 ? "max-sm:invisible" : ""}`}>{String(h).padStart(2, "0")}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Anneau (camembert évidé) : part de chaque type dans le total. Les parts nulles ne
 * sont pas dessinées ; survol d'une part ou de sa ligne de légende = mise en avant.
 */
export function Anneau({ parts, total, libelleTotal, formatMontant, formatPart, id }: {
  parts: { cle: string; libelle: string; couleur: string; valeur: number; detail: string }[];
  total: number; libelleTotal: string; formatMontant: (n: number) => string; formatPart: (p: number) => string; id: string;
}) {
  const [active, setActive] = useState<string | null>(null);
  const r = 62, epaisseur = 24, circonference = 2 * Math.PI * r, ecart = 2;
  const visibles = parts.filter((p) => p.valeur > 0);
  let cumul = 0;
  const arcs = visibles.map((p) => {
    const longueur = (p.valeur / total) * circonference;
    const arc = { ...p, debut: cumul, longueur: visibles.length > 1 ? Math.max(longueur - ecart, 0.5) : longueur };
    cumul += longueur;
    return arc;
  });
  const enAvant = parts.find((p) => p.cle === active);

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center" data-anneau={id}>
      <div className="relative size-44 shrink-0">
        <svg viewBox="0 0 160 160" className="size-full -rotate-90" role="img" aria-label={parts.map((p) => `${p.libelle} ${formatMontant(p.valeur)} (${formatPart(p.valeur / total)})`).join(", ")}>
          <circle cx="80" cy="80" r={r} fill="none" stroke="#eef0f3" strokeWidth={epaisseur} />
          {arcs.map((a) => (
            <circle key={a.cle} cx="80" cy="80" r={r} fill="none" stroke={a.couleur} data-part={a.cle}
              strokeWidth={active === a.cle ? epaisseur + 6 : epaisseur}
              strokeDasharray={`${a.longueur} ${circonference - a.longueur}`} strokeDashoffset={-a.debut}
              style={{ opacity: active === null || active === a.cle ? 1 : 0.45, transition: "opacity .15s, stroke-width .15s" }}
              onPointerEnter={() => setActive(a.cle)} onPointerLeave={() => setActive(null)} />
          ))}
        </svg>
        {/* Centre : total, ou la part survolée (valeur d'abord) */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center" data-centre-anneau>
          <span className="text-base font-semibold leading-tight text-page-fg">{formatMontant(enAvant ? enAvant.valeur : total)}</span>
          <span className="text-[11px] leading-tight text-page-muted">{enAvant ? `${enAvant.libelle} · ${formatPart(enAvant.valeur / total)}` : libelleTotal}</span>
        </div>
      </div>
      <ul className="m-0 w-full min-w-0 list-none space-y-1 p-0" data-legende>
        {parts.map((p) => (
          <li key={p.cle} tabIndex={0} className={`flex items-center gap-3 rounded-md px-2 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#22804f]/40 ${active === p.cle ? "bg-[#f1f4f7]" : ""}`}
            onPointerEnter={() => setActive(p.cle)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(p.cle)} onBlur={() => setActive(null)}
            data-ligne-type={p.cle}>
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: p.couleur }} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block text-page-fg">{p.libelle}</span>
              <span className="block text-xs text-page-muted">{p.detail}</span>
            </span>
            <span className="text-end">
              <span className="block font-semibold text-page-fg tabular-nums" data-montant-type>{formatMontant(p.valeur)}</span>
              <span className="block text-xs text-page-muted tabular-nums" data-part-type>{formatPart(total > 0 ? p.valeur / total : 0)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Barres horizontales classées (une seule couleur) : nom du livre, barre
 * proportionnelle, quantité au bout. Survol/focus : quantité et montant.
 */
export function BarresClassees({ elements, couleur, formatValeur, infobulle, id }: {
  elements: { nom: string; valeur: number }[]; couleur: string; formatValeur: (n: number) => string;
  infobulle: (i: number) => { libelle: string; valeur: string }[]; id: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...elements.map((e) => e.valeur));
  return (
    <ol className="m-0 list-none space-y-2 p-0" data-barres={id}>
      {elements.map((e, i) => (
        <li key={`${e.nom}-${i}`} tabIndex={0} aria-label={`${e.nom} : ${infobulle(i).map((l) => `${l.valeur} ${l.libelle}`).join(", ")}`}
          className={`relative grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 rounded-md px-1 py-0.5 outline-none focus-visible:ring-2 focus-visible:ring-[#22804f]/40 sm:grid-cols-[minmax(0,13rem)_1fr] ${active === i ? "bg-[#f1f4f7]" : ""}`}
          onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
          data-livre-classe={i}>
          <span className="truncate text-sm text-page-fg" title={e.nom}><bdi>{e.nom}</bdi></span>
          <span className="flex min-w-0 items-center gap-2">
            <span className="h-4 rounded-e-[4px]" style={{ width: `${(e.valeur / max) * 85}%`, minWidth: 2, backgroundColor: couleur }} data-largeur={e.valeur} />
            <span className="shrink-0 text-xs font-semibold text-page-fg tabular-nums" data-valeur-livre>{formatValeur(e.valeur)}</span>
          </span>
          {active === i && <Infobulle titre={e.nom} position="fin" lignes={infobulle(i)} />}
        </li>
      ))}
    </ol>
  );
}
