"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { BookOpen, PackagePlus, Pencil, Trash2 } from "lucide-react";
import { nomCategorie } from "@/lib/livres/categories";
import type { Livre } from "@/lib/livres/types";

type LivreCardProps = {
  livre: Livre;
  onEdit: (livre: Livre) => void;
  onDelete: (livre: Livre) => void;
  /** Gestion individuelle de la quantité (hors modale d'ajout) */
  onAdjust: (livre: Livre) => void;
};

/** Carte Bootstrap d'un livre : image en fond, modifier en haut, supprimer en pied. */
export function LivreCard({ livre, onEdit, onDelete, onAdjust }: LivreCardProps) {
  const t = useTranslations();
  const format = useFormatter();
  const locale = useLocale();

  return (
    <article className="card h-full overflow-hidden transition-shadow duration-150 hover:shadow-md" data-livre-id={livre.id}>
      {/* Image de couverture en arrière-plan */}
      <div
        className="relative h-44 bg-[#eef1f5] bg-cover bg-center"
        style={livre.imageUrl ? { backgroundImage: `url("${livre.imageUrl}")` } : undefined}
        role={livre.imageUrl ? "img" : undefined}
        aria-label={livre.imageUrl ? livre.nom : undefined}
      >
        {!livre.imageUrl && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-page-subtle">
            <BookOpen className="size-8" aria-hidden="true" />
            <span className="text-xs">{t("librairie.card.noImage")}</span>
          </div>
        )}
        <button
          type="button"
          onClick={() => onEdit(livre)}
          className="btn btn-light btn-sm absolute end-2 top-2 flex size-9 items-center justify-center rounded-full p-0 shadow-sm"
          aria-label={t("librairie.card.edit", { name: livre.nom })}
          title={t("librairie.card.edit", { name: livre.nom })}
        >
          <Pencil className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="card-body flex flex-col gap-2 p-4">
        <h3 className="card-title m-0 line-clamp-2 text-base font-semibold text-page-fg">{livre.nom}</h3>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-[#eef1f5] px-2.5 py-0.5 font-medium text-page-muted">{nomCategorie(livre.categorie, locale)}</span>
          <span className="rounded-full bg-[#e8f5ee] px-2.5 py-0.5 font-medium text-[#1d6b43]">
            {t(`common.bookTypes.${livre.type}`)}
          </span>
        </div>
        <dl className="mt-auto grid grid-cols-2 gap-2 pt-2 text-sm">
          <div>
            <dt className="text-xs text-page-muted">{t("librairie.card.price")}</dt>
            <dd className="m-0 font-semibold text-page-fg">
              {format.number(livre.prixVente, { style: "currency", currency: "MRU", maximumFractionDigits: 2, numberingSystem: "latn" })}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-page-muted">{t("librairie.card.stock")}</dt>
            <dd className="m-0 font-semibold text-page-fg" data-quantite={livre.stock}>{format.number(livre.stock, { numberingSystem: "latn" })}</dd>
          </div>
        </dl>
      </div>

      <div className="card-footer flex items-center justify-between gap-2 bg-white px-4 py-3">
        <button
          type="button"
          onClick={() => onAdjust(livre)}
          className="btn btn-outline-secondary btn-sm inline-flex items-center gap-1.5"
          aria-label={t("librairie.card.adjustLabel", { name: livre.nom })}
          data-action="ajuster-quantite"
        >
          <PackagePlus className="size-4" aria-hidden="true" />
          {t("librairie.card.adjust")}
        </button>
        <button
          type="button"
          onClick={() => onDelete(livre)}
          className="btn btn-outline-danger btn-sm inline-flex items-center gap-1.5"
          aria-label={t("librairie.card.delete", { name: livre.nom })}
        >
          <Trash2 className="size-4" aria-hidden="true" />
          {t("librairie.card.deleteLabel")}
        </button>
      </div>
    </article>
  );
}
