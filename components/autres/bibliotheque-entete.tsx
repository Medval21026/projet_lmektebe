"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Pencil, Phone } from "lucide-react";
import { modifierBibliothequeAutres } from "@/app/bibliotheques-autres/actions";
import type { BibliothequeAutre } from "@/lib/livres/autres-types";
import { DefinirFilAriane } from "@/components/layout/fil-ariane";
import { BibliothequeFormModal } from "./bibliotheque-form-modal";
import { LogoBibliotheque } from "./bibliotheques-liste";

/**
 * Bandeau de la page d'une bibliothèque (vert sombre, comme la sidebar) : logo
 * ou initiale, nom, téléphone, commission actuelle (badge doré), « Appeler » et
 * « Modifier ». Ajoute le nom de la bibliothèque au fil d'Ariane de l'en-tête.
 */
export function BibliothequeEntete({ bibliotheque }: { bibliotheque: BibliothequeAutre }) {
  const t = useTranslations("autres");
  const format = useFormatter();
  const router = useRouter();
  const [edition, setEdition] = useState(0);
  const pourcentage = `${format.number(bibliotheque.commission, { maximumFractionDigits: 2, numberingSystem: "latn" })}%`;

  return (
    <section className="overflow-hidden rounded-2xl bg-sidebar text-white shadow-sm" data-entete-bibliotheque>
      <DefinirFilAriane libelle={bibliotheque.nom} />
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div className="flex min-w-0 items-center gap-4">
          <span className="rounded-2xl bg-white p-1 [&>span]:border-0 [&>span]:bg-white!">
            <LogoBibliotheque bibliotheque={bibliotheque} taille="size-14 sm:size-16" />
          </span>
          <div className="min-w-0">
            <h1 className="m-0 break-words text-2xl font-bold text-white sm:text-[1.9rem]" data-nom-bibliotheque><bdi>{bibliotheque.nom}</bdi></h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-sidebar-muted">
              {bibliotheque.telephone && (
                <span className="inline-flex items-center gap-1.5"><Phone className="size-4" aria-hidden="true" /><span dir="ltr">{bibliotheque.telephone}</span></span>
              )}
              <span className="inline-flex items-center rounded-full bg-brand-gold px-3 py-1 text-xs font-bold text-[#2a2207]" data-commission>
                {t("currentCommission", { value: pourcentage })}
              </span>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {bibliotheque.telephone && (
            <a href={`tel:${bibliotheque.telephone.replace(/[^\d+]/g, "")}`}
              className="btn inline-flex h-11 items-center gap-2 border-white/30 bg-white/5 px-4 text-white no-underline hover:border-white/50 hover:bg-white/10 hover:text-white" data-appeler>
              <Phone className="size-4" aria-hidden="true" />{t("detail.call")}
            </a>
          )}
          <button type="button" className="btn inline-flex h-11 items-center gap-2 border-white bg-white px-4 text-page-fg hover:bg-[#eef2ee] hover:text-page-fg" onClick={() => setEdition(Date.now())} data-modifier-bibliotheque>
            <Pencil className="size-4" aria-hidden="true" />{t("edit")}
          </button>
        </div>
      </div>
      {edition > 0 && (
        <BibliothequeFormModal key={edition} bibliotheque={bibliotheque} action={modifierBibliothequeAutres.bind(null, bibliotheque.id)}
          onHide={() => setEdition(0)} onSuccess={() => { setEdition(0); router.refresh(); }} />
      )}
    </section>
  );
}
