"use client";

import { useState, type ReactNode } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { BookOpen, Check, Search } from "lucide-react";
import { normaliserRecherche, nomCorrespond } from "@/lib/livres/recherche";
import { formaterMontant } from "@/lib/format/montant";
import type { TypeLivre } from "@/lib/livres/types";

/** Livre proposé dans la liste de choix (chaque espace fournit SES livres, son stock et son prix). */
export type LivreAChoisir = {
  id: number;
  nom: string;
  type?: TypeLivre | null;
  edition?: string | null;
  imageUrl?: string | null;
  stock: number;
  prix: number;
};

type Props<L extends LivreAChoisir> = {
  livres: L[];
  /** Livres déjà choisis (cochés) */
  choisis: Set<number>;
  onBasculer: (livre: L) => void;
  textes: {
    titre: string;
    recherche: string;
    placeholder: string;
    /** « 12 livres » */
    compte: (n: number, texte: string) => string;
    aucunResultat: string;
    vide: string;
    rupture: string;
    stock: (texte: string) => string;
    prix: (texte: string) => string;
  };
  /** Pastille propre à l'espace sous le livre (ex. « Déjà dans cette bibliothèque ») */
  pastille?: (livre: L) => ReactNode;
  /** Attributs propres à l'espace sur chaque livre (repères de tests, etc.) */
  attributsLivre?: (livre: L) => Record<string, string | number | undefined>;
  attributsRecherche?: Record<string, string | undefined>;
  /** Liste invalide (ex. aucun livre choisi) : contour rouge de la recherche */
  invalide?: boolean;
};

/** Miniature de couverture (ou icône). */
export function Couverture({ url, taille = "w-10" }: { url?: string | null; taille?: string }) {
  return (
    <span className={`flex aspect-[3/4] ${taille} shrink-0 items-center justify-center overflow-hidden rounded bg-[#eef2ee]`}>
      {url ? <img src={url} alt="" className="size-full object-cover" loading="lazy" data-choix-couverture /> : <BookOpen className="size-4 text-page-subtle" aria-hidden="true" />}
    </span>
  );
}

/**
 * Liste de choix des livres, commune aux espaces (présentation de « Ajouter un livre »
 * des Bibliothèques associées) : recherche par titre (tashkil, hamza… ignorés),
 * couverture, titre, type, édition, stock et prix de l'espace ; un clic coche ou
 * décoche le livre, plusieurs livres à la suite. Un livre en rupture ne peut pas
 * être coché. Le composant n'a aucune donnée propre : chaque espace lui passe les siennes.
 */
export function ChoixLivres<L extends LivreAChoisir>({ livres, choisis, onBasculer, textes, pastille, attributsLivre, attributsRecherche, invalide }: Props<L>) {
  const tTypes = useTranslations("common.bookTypes");
  const format = useFormatter();
  const locale = useLocale();
  const [recherche, setRecherche] = useState("");
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const q = normaliserRecherche(recherche);
  const visibles = livres.filter((l) => nomCorrespond(l.nom, q));

  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-2" data-choix-livres>
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-sm font-bold text-page-fg">{textes.titre}</h3>
        <span className="text-xs text-page-muted tabular-nums">{textes.compte(visibles.length, nombre(visibles.length))}</span>
      </div>
      <label className="relative block">
        <span className="sr-only">{textes.recherche}</span>
        <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-page-subtle" aria-hidden="true" />
        <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder={textes.placeholder} dir="auto"
          aria-invalid={invalide || undefined} className={`form-control ps-9 ${invalide ? "is-invalid bg-none!" : ""}`} data-choix-recherche {...attributsRecherche} />
      </label>
      {visibles.length === 0 ? (
        <p className="m-0 rounded-lg bg-[#f4f6f3] px-3 py-6 text-center text-sm text-page-muted" data-choix-aucun>{livres.length ? textes.aucunResultat : textes.vide}</p>
      ) : (
        <ul className="m-0 max-h-[52vh] list-none space-y-1.5 overflow-y-auto p-0 pe-1" aria-label={textes.titre}>
          {visibles.map((l) => {
            const choisi = choisis.has(l.id);
            const vide = l.stock <= 0;
            return (
              <li key={l.id}>
                <button type="button" onClick={() => onBasculer(l)} disabled={vide && !choisi} aria-pressed={choisi}
                  className={`flex w-full items-center gap-3 rounded-xl border px-2.5 py-2 text-start transition-colors ${choisi ? "border-[#1b5e3b] bg-[#eef6f1]" : "border-card-border bg-white hover:bg-[#f7f9f7]"} disabled:cursor-not-allowed disabled:opacity-55`}
                  data-choix-livre={l.id} data-choisi={choisi || undefined} {...attributsLivre?.(l)}>
                  <Couverture url={l.imageUrl} />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-sm font-semibold leading-snug text-page-fg">{l.nom}</span>
                    {(l.type || l.edition) && (
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-page-muted">
                        {l.type && <span data-type>{tTypes(l.type)}</span>}
                        {l.edition && <span className="truncate">{l.type ? "· " : ""}{l.edition}</span>}
                      </span>
                    )}
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
                      <span className={vide ? "font-semibold text-[#c2413a]" : "text-page-muted"} data-choix-stock={l.stock}>
                        {vide ? textes.rupture : textes.stock(nombre(l.stock))}
                      </span>
                      <span className="text-page-muted" data-choix-prix={l.prix}>{textes.prix(formaterMontant(l.prix, locale))}</span>
                    </span>
                    {pastille?.(l)}
                  </span>
                  <span className={`flex size-6 shrink-0 items-center justify-center rounded-md border ${choisi ? "border-[#1b5e3b] bg-[#1b5e3b] text-white" : "border-[#cfd8cf] bg-white"}`} aria-hidden="true">
                    {choisi && <Check className="size-4" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
