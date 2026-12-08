"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronDown, Search } from "lucide-react";
import { nomCorrespond, normaliserRecherche } from "@/lib/livres/recherche";
import type { LivreVendable } from "@/lib/livres/vente-groupe-types";

const NOMBRE_INITIAL = 5;

type SelecteurLivresProps = {
  livres: LivreVendable[];
  /** Livres déjà dans la vente (non proposés) */
  exclus: Set<number>;
  onChoisir: (livre: LivreVendable) => void;
  invalide?: boolean;
};

/**
 * Select avec recherche (combobox ARIA) : 5 livres au départ, recherche par nom
 * (tashkil, hamza… ignorés), « Afficher tous les livres » pour développer la liste.
 * Clavier : ↑ ↓ pour se déplacer, Entrée pour ajouter, Échap pour fermer.
 */
export function SelecteurLivres({ livres, exclus, onChoisir, invalide }: SelecteurLivresProps) {
  const t = useTranslations("groupSale");
  const format = useFormatter();
  const id = useId();
  const champ = useRef<HTMLInputElement>(null);
  const [texte, setTexte] = useState("");
  const [ouvert, setOuvert] = useState(false);
  const [tout, setTout] = useState(false);
  const [actif, setActif] = useState(0);

  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", minimumFractionDigits: 0, maximumFractionDigits: 2, numberingSystem: "latn" });

  const disponibles = useMemo(() => livres.filter((l) => !exclus.has(l.id)), [livres, exclus]);
  const recherche = normaliserRecherche(texte);
  const correspondants = useMemo(() => disponibles.filter((l) => nomCorrespond(l.nom, recherche)), [disponibles, recherche]);
  // Sans recherche : 5 livres, puis tous sur demande ; avec recherche : tous les résultats
  const affiches = recherche || tout ? correspondants : correspondants.slice(0, NOMBRE_INITIAL);
  const restants = correspondants.length - affiches.length;
  const actifBorne = Math.min(actif, Math.max(affiches.length - 1, 0));

  const choisir = (livre: LivreVendable) => {
    if (livre.stock <= 0) return;
    onChoisir(livre);
    setTexte("");
    setActif(0);
    champ.current?.focus();
  };

  const clavier = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOuvert(true); setActif(Math.min(actifBorne + 1, affiches.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActif(Math.max(actifBorne - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); if (ouvert && affiches[actifBorne]) choisir(affiches[actifBorne]); else setOuvert(true); }
    else if (e.key === "Escape" && ouvert) { e.preventDefault(); e.stopPropagation(); setOuvert(false); }
  };

  return (
    <div className="relative" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOuvert(false); }}>
      <label htmlFor={`${id}-champ`} className="form-label mb-1 text-sm font-medium">{t("addBook")}</label>
      <div className="relative">
        <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-page-subtle" aria-hidden="true" />
        <input
          ref={champ}
          id={`${id}-champ`}
          type="text"
          role="combobox"
          aria-expanded={ouvert}
          aria-controls={`${id}-liste`}
          aria-autocomplete="list"
          aria-activedescendant={ouvert && affiches[actifBorne] ? `${id}-option-${affiches[actifBorne].id}` : undefined}
          aria-invalid={invalide || undefined}
          autoComplete="off"
          className={`form-control h-10 ps-9 pe-9 text-sm ${invalide ? "is-invalid bg-none!" : ""}`}
          placeholder={t("searchPlaceholder")}
          value={texte}
          onChange={(e) => { setTexte(e.target.value); setOuvert(true); setActif(0); }}
          onFocus={() => setOuvert(true)}
          onClick={() => setOuvert(true)}
          onKeyDown={clavier}
          data-selecteur-livres
        />
        <button type="button" tabIndex={-1} className="absolute end-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded text-page-subtle hover:text-page-fg"
          aria-label={t("toggleList")} onMouseDown={(e) => e.preventDefault()} onClick={() => { setOuvert(!ouvert); champ.current?.focus(); }}>
          <ChevronDown className={`size-4 transition-transform ${ouvert ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      </div>

      {ouvert && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg border border-card-border bg-white shadow-lg">
          <ul id={`${id}-liste`} role="listbox" aria-label={t("addBook")} className="m-0 max-h-64 list-none overflow-y-auto p-1">
            {affiches.length === 0 && (
              <li className="px-3 py-2.5 text-sm text-page-muted" role="presentation">{disponibles.length === 0 ? t("allAdded") : t("noMatch")}</li>
            )}
            {affiches.map((l, i) => {
              const rupture = l.stock <= 0;
              return (
                <li
                  key={l.id}
                  id={`${id}-option-${l.id}`}
                  role="option"
                  aria-selected={i === actifBorne}
                  aria-disabled={rupture || undefined}
                  data-option-livre={l.id}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActif(i)}
                  onClick={() => choisir(l)}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-sm ${
                    rupture ? "cursor-not-allowed opacity-50" : i === actifBorne ? "bg-[#e8f1eb]" : "hover:bg-[#f2f5f2]"
                  }`}
                >
                  <span className="min-w-0 truncate font-medium text-page-fg"><bdi>{l.nom}</bdi></span>
                  <span className="shrink-0 text-xs text-page-muted tabular-nums">
                    {rupture ? <span className="font-semibold text-[#a3302a]">{t("outOfStock")}</span> : `${montant(l.prixVente)} · ${t("inStock", { n: nombre(l.stock) })}`}
                  </span>
                </li>
              );
            })}
          </ul>
          {restants > 0 && (
            <button type="button" className="block w-full border-t border-card-border bg-[#f6f8f6] px-3 py-2 text-start text-sm font-medium text-[#17533a] hover:bg-[#e8f1eb]"
              onMouseDown={(e) => e.preventDefault()} onClick={() => { setTout(true); champ.current?.focus(); }} data-afficher-tous>
              {t("showAll", { n: nombre(correspondants.length) })}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
