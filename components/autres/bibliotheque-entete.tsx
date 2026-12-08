"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowLeft, Pencil, Percent, Phone } from "lucide-react";
import { modifierBibliothequeAutres } from "@/app/bibliotheques-autres/actions";
import type { BibliothequeAutre } from "@/lib/livres/autres-types";
import { BibliothequeFormModal } from "./bibliotheque-form-modal";
import { LogoBibliotheque } from "./bibliotheques-liste";

/** En-tête de la page d'une bibliothèque : logo, nom, téléphone, commission actuelle, « Modifier ». */
export function BibliothequeEntete({ bibliotheque }: { bibliotheque: BibliothequeAutre }) {
  const t = useTranslations("autres");
  const format = useFormatter();
  const router = useRouter();
  const [edition, setEdition] = useState(0);
  const pourcentage = `${format.number(bibliotheque.commission, { maximumFractionDigits: 2, numberingSystem: "latn" })} %`;

  return (
    <div className="space-y-3">
      <Link href="/bibliotheques-autres" className="inline-flex items-center gap-1.5 text-sm text-page-muted no-underline hover:text-page-fg" data-retour>
        <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />{t("back")}
      </Link>
      <div className="card flex-row flex-wrap items-center gap-4 p-4" data-entete-bibliotheque>
        <LogoBibliotheque bibliotheque={bibliotheque} taille="size-16" />
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="m-0 text-xl font-bold break-words text-page-fg" data-nom-bibliotheque><bdi>{bibliotheque.nom}</bdi></h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-page-muted">
            {bibliotheque.telephone && (
              <span className="inline-flex items-center gap-1.5"><Phone className="size-3.5" aria-hidden="true" /><span dir="ltr">{bibliotheque.telephone}</span></span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f5ee] px-2 py-0.5 text-xs font-semibold text-[#1d6b43]" data-commission>
              <Percent className="size-3" aria-hidden="true" />{t("currentCommission", { value: pourcentage })}
            </span>
          </div>
        </div>
        <button type="button" className="btn btn-outline-primary btn-sm inline-flex items-center gap-1.5" onClick={() => setEdition(Date.now())} data-modifier-bibliotheque>
          <Pencil className="size-4" aria-hidden="true" />{t("edit")}
        </button>
      </div>
      {edition > 0 && (
        <BibliothequeFormModal key={edition} bibliotheque={bibliotheque} action={modifierBibliothequeAutres.bind(null, bibliotheque.id)}
          onHide={() => setEdition(0)} onSuccess={() => { setEdition(0); router.refresh(); }} />
      )}
    </div>
  );
}
