"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { BookOpen, Library, Percent, Phone, Plus } from "lucide-react";
import { creerBibliothequeAutres } from "@/app/bibliotheques-autres/actions";
import type { BibliothequeAutre } from "@/lib/livres/autres-types";
import { ChampRecherche } from "@/components/livres/champ-recherche";
import { BibliothequeFormModal } from "./bibliotheque-form-modal";

/** Logo de la bibliothèque, ou ses initiales sur fond vert clair. */
export function LogoBibliotheque({ bibliotheque, taille = "size-14" }: { bibliotheque: Pick<BibliothequeAutre, "nom" | "logoUrl">; taille?: string }) {
  return (
    <span className={`flex ${taille} shrink-0 items-center justify-center overflow-hidden rounded-xl border border-card-border bg-[#e8f5ee] text-[#1d6b43]`}>
      {bibliotheque.logoUrl
        ? <img src={bibliotheque.logoUrl} alt="" className="size-full bg-white object-contain" />
        : <Library className="size-1/2" aria-hidden="true" />}
    </span>
  );
}

/** Page principale : une carte par bibliothèque partenaire, et « + Ajouter une bibliothèque ». */
export function BibliothequesListe({ bibliotheques, total, recherche }: { bibliotheques: BibliothequeAutre[]; total: number; recherche: string }) {
  const t = useTranslations("autres");
  const format = useFormatter();
  const router = useRouter();
  const [ajout, setAjout] = useState(0);
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const pourcentage = (n: number) => `${format.number(n, { maximumFractionDigits: 2, numberingSystem: "latn" })} %`;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 max-w-2xl text-sm text-page-muted">{t("listHint")}</p>
        <button type="button" className="btn btn-primary inline-flex items-center gap-2" onClick={() => setAjout(Date.now())} data-ajouter-bibliotheque>
          <Plus className="size-4" aria-hidden="true" />{t("addLibrary")}
        </button>
      </div>

      {/* Recherche par nom ou par numéro de téléphone */}
      {total > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <ChampRecherche valeurInitiale={recherche} chemin="/bibliotheques-autres"
            libelle={t("searchLabel")} placeholder={t("searchPlaceholder")} libelleEffacer={t("searchClear")} />
          {recherche && <span className="text-sm text-page-muted sm:order-first" data-resultats>{t("searchResults", { n: bibliotheques.length, formatted: nombre(bibliotheques.length) })}</span>}
        </div>
      )}

      {bibliotheques.length === 0 ? (
        <div className="card">
          <div className="card-body flex flex-col items-center gap-2 py-14 text-center" data-bibliotheques-vide>
            <Library className="size-10 text-page-subtle" aria-hidden="true" />
            <p className="m-0 text-sm text-page-muted">{recherche ? t("noResults", { q: recherche }) : t("empty")}</p>
          </div>
        </div>
      ) : (
        <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 xl:grid-cols-3" aria-label={t("listLabel")} data-bibliotheques>
          {bibliotheques.map((b) => (
            <li key={b.id}>
              <Link href={`/bibliotheques-autres/${b.id}`} data-bibliotheque={b.id}
                className="card flex h-full flex-row items-center gap-4 p-4 text-page-fg no-underline transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-accent">
                <LogoBibliotheque bibliotheque={b} />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="truncate text-base font-semibold" data-nom-bibliotheque><bdi>{b.nom}</bdi></div>
                  {b.telephone && (
                    <div className="flex items-center gap-1.5 text-sm text-page-muted">
                      <Phone className="size-3.5 shrink-0" aria-hidden="true" /><span dir="ltr" data-telephone>{b.telephone}</span>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f5ee] px-2 py-0.5 font-semibold text-[#1d6b43]" data-commission>
                      <Percent className="size-3" aria-hidden="true" />{t("commissionBadge", { value: pourcentage(b.commission) })}
                    </span>
                    <span className="inline-flex items-center gap-1 text-page-muted">
                      <BookOpen className="size-3.5" aria-hidden="true" />{t("booksCount", { n: b.nombreLivres, formatted: nombre(b.nombreLivres) })}
                    </span>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {ajout > 0 && (
        <BibliothequeFormModal key={ajout} action={creerBibliothequeAutres} onHide={() => setAjout(0)}
          onSuccess={(_nom, id) => { setAjout(0); router.push(`/bibliotheques-autres/${id}`); }} />
      )}
    </section>
  );
}
