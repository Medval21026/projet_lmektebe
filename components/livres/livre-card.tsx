"use client";

import { useFormatter, useTranslations, useLocale } from "next-intl";
import { BookOpen, BookMarked, Layers, PackagePlus, Pencil, ShoppingCart, Tag, Trash2 } from "lucide-react";
import { TYPES_LIVRE, etatStockLivre, type Livre, type TypeLivre } from "@/lib/livres/types";
import type { SeuilsStock } from "@/lib/livres/seuils-types";
import { formaterMontant } from "@/lib/format/montant";

/** Trois barres de hauteur croissante, pleines jusqu'à la taille du livre (petit = 1, moyen = 2, grand = 3). */
export function IconeTaille({ type }: { type: TypeLivre }) {
  const niveau = TYPES_LIVRE.indexOf(type) + 1;
  return (
    <span className="flex h-[18px] items-end gap-[3px]" aria-hidden="true">
      {[10, 14, 18].map((h, i) => (
        <span key={h} className={`w-[5px] rounded-sm ${i < niveau ? "bg-[#1b5e3b]" : "bg-[#dfe5df]"}`} style={{ height: h }} />
      ))}
    </span>
  );
}

type LivreCardProps = {
  livre: Livre;
  onEdit: (livre: Livre) => void;
  onDelete: (livre: Livre) => void;
  /** Gestion individuelle de la quantité (hors modale d'ajout) */
  onAdjust: (livre: Livre) => void;
  /** Absent : pas de bouton « Vendre » (Entrepôt : seule la vente par groupe existe) */
  onSell?: (livre: Livre) => void;
  /** Seuils de stock de l'espace du livre : badge Disponible / Stock faible / Rupture */
  seuils: SeuilsStock;
};

/**
 * Carte compacte d'un livre : couverture bien visible, quantité et prix avec icônes,
 * disponibilité, et actions Vendre / Quantité / Supprimer (modifier en haut).
 */
export function LivreCard({ livre, onEdit, onDelete, onAdjust, onSell, seuils }: LivreCardProps) {
  const t = useTranslations();
  const format = useFormatter();
  const locale = useLocale();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });

  const etat = etatStockLivre(livre, seuils);
  const badge = {
    disponible: { classe: "bg-[#1b5e3b] text-white", texte: t("librairie.card.available") },
    faible: { classe: "bg-[#f4b740] text-[#3d2a00]", texte: t("librairie.card.lowStock") },
    rupture: { classe: "bg-[#c2413a] text-white", texte: t("librairie.card.outOfStock") },
  }[etat];

  return (
    <article className="card h-full overflow-hidden transition-shadow duration-150 hover:shadow-md" data-livre-id={livre.id} data-etat={etat}
      data-propriete={livre.propriete ?? "personnel"}>
      <div className="card-body flex gap-4 p-4 sm:p-5">
        {/* Informations */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start gap-2">
            <h3 className="card-title m-0 line-clamp-2 flex-1 text-base font-bold leading-snug text-page-fg">{livre.nom}</h3>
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
          <dl className="m-0 mt-auto space-y-1.5 pt-3 text-sm">
            {/* Taille du livre en icône : 1, 2 ou 3 barres pleines (petit / moyen / grand), nom au survol */}
            <div className="flex items-center gap-2">
              <dt className="sr-only">{t("librairie.card.type")}</dt>
              <dd className="m-0" data-type={livre.type} title={t(`common.bookTypes.${livre.type}`)}>
                <IconeTaille type={livre.type} />
                <span className="sr-only">{t(`common.bookTypes.${livre.type}`)}</span>
              </dd>
            </div>
            <div className="flex items-center gap-2">
              <dt className="flex items-center text-[#1b5e3b]" title={t("librairie.card.stock")}>
                <Layers className="size-4" aria-hidden="true" />
                <span className="sr-only">{t("librairie.card.stock")}</span>
              </dt>
              <dd className="m-0 font-semibold text-page-fg" data-quantite={livre.stock}>
                {t("librairie.books.copiesCount", { count: livre.stock, n: nombre(livre.stock) })}
              </dd>
            </div>
            <div className="flex items-center gap-2">
              <dt className="flex items-center text-[#1b5e3b]" title={t("librairie.card.price")}>
                <Tag className="size-4" aria-hidden="true" />
                <span className="sr-only">{t("librairie.card.price")}</span>
              </dt>
              <dd className="m-0 font-semibold text-page-fg" data-prix={livre.prixVente}>
                {formaterMontant(livre.prixVente, locale)}
              </dd>
            </div>
          </dl>
        </div>
        {/* Couverture en fin de ligne (à gauche en arabe, à droite en français), grande, au format d'un livre */}
        <div className="relative w-28 shrink-0 sm:w-32">
          <div className="aspect-[3/4] overflow-hidden rounded-xl bg-[#eef2ee] shadow-sm ring-1 ring-black/5">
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

      <div className="card-footer flex items-center gap-2 border-card-border bg-[#fafbfa] px-4 py-3 sm:px-5">
        {onSell && <button
          type="button"
          onClick={() => onSell(livre)}
          disabled={livre.stock === 0}
          className="btn btn-primary btn-sm inline-flex h-9 items-center gap-1.5"
          aria-label={t("librairie.card.sellLabel", { name: livre.nom })}
          data-action="vendre"
        >
          <ShoppingCart className="size-4" aria-hidden="true" />
          {t("librairie.card.sell")}
        </button>}
        <button
          type="button"
          onClick={() => onAdjust(livre)}
          className="btn btn-outline-secondary btn-sm inline-flex h-9 items-center gap-1.5"
          aria-label={t("librairie.card.adjustLabel", { name: livre.nom })}
          data-action="ajuster-quantite"
        >
          <PackagePlus className="size-4" aria-hidden="true" />
          {t("librairie.card.adjust")}
        </button>
        <button
          type="button"
          onClick={() => onDelete(livre)}
          className="btn btn-outline-danger btn-sm ms-auto inline-flex size-9 items-center justify-center rounded-xl p-0"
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
