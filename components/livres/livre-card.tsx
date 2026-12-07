"use client";

import { useFormatter, useTranslations } from "next-intl";
import { BookOpen, BookMarked, Layers, PackagePlus, Pencil, ShoppingCart, Tag, Trash2 } from "lucide-react";
import { SEUIL_STOCK_FAIBLE, type Livre } from "@/lib/livres/types";

type LivreCardProps = {
  livre: Livre;
  onEdit: (livre: Livre) => void;
  onDelete: (livre: Livre) => void;
  /** Gestion individuelle de la quantité (hors modale d'ajout) */
  onAdjust: (livre: Livre) => void;
  onSell: (livre: Livre) => void;
};

/**
 * Carte compacte d'un livre : couverture bien visible, quantité et prix avec icônes,
 * disponibilité, et actions Vendre / Quantité / Supprimer (modifier en haut).
 */
export function LivreCard({ livre, onEdit, onDelete, onAdjust, onSell }: LivreCardProps) {
  const t = useTranslations();
  const format = useFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });

  const etat = livre.stock === 0 ? "rupture" : livre.stock <= SEUIL_STOCK_FAIBLE ? "faible" : "disponible";
  const badge = {
    disponible: { classe: "bg-[#22804f] text-white", texte: t("librairie.card.available") },
    faible: { classe: "bg-[#f4b740] text-[#3d2a00]", texte: t("librairie.card.lowStock") },
    rupture: { classe: "bg-[#c2413a] text-white", texte: t("librairie.card.outOfStock") },
  }[etat];

  return (
    <article className="card h-full overflow-hidden transition-shadow duration-150 hover:shadow-md" data-livre-id={livre.id} data-etat={etat}>
      <div className="card-body flex gap-4 p-4">
        {/* Informations */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start gap-2">
            <h3 className="card-title m-0 line-clamp-2 flex-1 text-base font-semibold leading-snug text-page-fg">{livre.nom}</h3>
            <button
              type="button"
              onClick={() => onEdit(livre)}
              className="btn btn-light btn-sm -me-1 -mt-1 flex size-8 shrink-0 items-center justify-center rounded-full p-0"
              aria-label={t("librairie.card.edit", { name: livre.nom })}
              title={t("librairie.card.edit", { name: livre.nom })}
              data-action="modifier"
            >
              <Pencil className="size-3.5" aria-hidden="true" />
            </button>
          </div>
          {livre.edition && (
            <p className="m-0 mt-0.5 flex min-w-0 items-start gap-1.5 text-xs leading-5 text-page-muted" data-edition>
              <BookMarked className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span className="sr-only">{t("librairie.card.edition")} :</span>
              <bdi className="min-w-0 break-words">{livre.edition}</bdi>
            </p>
          )}
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {/* Type de livre : seul classement (petit / moyen / grand) */}
            <span className="rounded-full bg-[#e8f5ee] px-2 py-0.5 text-xs font-medium text-[#1d6b43]" data-type={livre.type}>
              <span className="sr-only">{t("librairie.card.type")} : </span>
              {t(`common.bookTypes.${livre.type}`)}
            </span>
            {/* Propriété (facultative) : Mes livres / Les livres de commerce */}
            {livre.propriete && (
              <span className="rounded-full bg-[#e8f0fb] px-2 py-0.5 text-xs font-medium text-[#1f4f99]" data-propriete={livre.propriete}>
                <span className="sr-only">{t("librairie.card.ownership")} : </span>
                {t(`librairie.ownership.${livre.propriete}`)}
              </span>
            )}
          </div>

          <dl className="m-0 mt-auto space-y-1.5 pt-3 text-sm">
            <div className="flex items-center gap-2">
              <dt className="flex items-center text-[#2f6fd1]" title={t("librairie.card.stock")}>
                <Layers className="size-4" aria-hidden="true" />
                <span className="sr-only">{t("librairie.card.stock")}</span>
              </dt>
              <dd className="m-0 font-semibold text-page-fg" data-quantite={livre.stock}>
                {t("librairie.books.copiesCount", { count: livre.stock, n: nombre(livre.stock) })}
              </dd>
            </div>
            <div className="flex items-center gap-2">
              <dt className="flex items-center text-[#2f6fd1]" title={t("librairie.card.price")}>
                <Tag className="size-4" aria-hidden="true" />
                <span className="sr-only">{t("librairie.card.price")}</span>
              </dt>
              <dd className="m-0 font-semibold text-page-fg" data-prix={livre.prixVente}>
                {format.number(livre.prixVente, { style: "currency", currency: "MRU", minimumFractionDigits: 2, maximumFractionDigits: 2, numberingSystem: "latn" })}
              </dd>
            </div>
          </dl>
        </div>
        {/* Couverture en fin de ligne (à gauche en arabe, à droite en français), grande, au format d'un livre */}
        <div className="relative w-28 shrink-0 sm:w-32">
          <div className="aspect-[3/4] overflow-hidden rounded-lg bg-[#eef1f5] shadow-sm ring-1 ring-black/5">
            {livre.imageUrl ? (
              <img src={livre.imageUrl} alt={livre.nom} loading="lazy" className="size-full object-cover" data-couverture />
            ) : (
              <div className="flex size-full flex-col items-center justify-center gap-1.5 text-page-subtle">
                <BookOpen className="size-7" aria-hidden="true" />
                <span className="px-1 text-center text-[11px]">{t("librairie.card.noImage")}</span>
              </div>
            )}
          </div>
          <span className={`absolute end-1.5 top-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-sm ${badge.classe}`} data-badge>
            {badge.texte}
          </span>
        </div>

      </div>

      <div className="card-footer flex items-center gap-2 bg-white px-4 py-3">
        <button
          type="button"
          onClick={() => onSell(livre)}
          disabled={livre.stock === 0}
          className="btn btn-primary btn-sm inline-flex items-center gap-1.5"
          aria-label={t("librairie.card.sellLabel", { name: livre.nom })}
          data-action="vendre"
        >
          <ShoppingCart className="size-4" aria-hidden="true" />
          {t("librairie.card.sell")}
        </button>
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
          className="btn btn-outline-danger btn-sm ms-auto inline-flex size-8 items-center justify-center p-0"
          aria-label={t("librairie.card.delete", { name: livre.nom })}
          title={t("librairie.card.delete", { name: livre.nom })}
          data-action="supprimer"
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
