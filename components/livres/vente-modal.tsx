"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useFormatter, useTranslations, useLocale } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { BookOpen, Check, TrendingDown, TrendingUp, ShoppingCart } from "lucide-react";
import type { CleErreur, Livre, ResultatVente } from "@/lib/livres/types";
import { Compteur } from "./compteur";
import { formaterMontant, uniteMonnaie } from "@/lib/format/montant";

type VenteModalProps = {
  livre: Livre;
  /** Server Action de l'espace concerné */
  vendre: (id: number, quantite: string, prix: string) => Promise<ResultatVente>;
  onHide: () => void;
  onSuccess: (resultat: Extract<ResultatVente, { statut: "succes" }>) => void;
  /** Quantité proposée à l'ouverture (bornée par le stock) ; défaut : 1 */
  quantiteInitiale?: number;
  /** Ligne d'information sous le livre (ex. client d'un achat pour client) */
  contexte?: ReactNode;
};

const enCentimes = (n: number) => Math.round(n * 100);

/**
 * Vente d'un livre (modale compacte) : quantité (− / +, bornée par le stock) et prix
 * unitaire modifiable — inférieur (remise, signalée) ou supérieur au prix du livre.
 * Le total se met à jour en direct. Le serveur revérifie le stock avant d'enregistrer.
 */
export function VenteModal({ livre, vendre, onHide, onSuccess, quantiteInitiale = 1, contexte }: VenteModalProps) {
  const t = useTranslations();
  const format = useFormatter();
  const locale = useLocale();
  const [stock, setStock] = useState(livre.stock);
  const [quantite, setQuantite] = useState(livre.stock > 0 ? String(Math.max(1, Math.min(quantiteInitiale, livre.stock))) : "0");
  const [prix, setPrix] = useState(String(livre.prixVente));
  const [erreur, setErreur] = useState<{ cle: CleErreur; n?: number } | null>(null);
  const [enCours, startTransition] = useTransition();

  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);

  const qte = /^\d+$/.test(quantite) ? Number(quantite) : NaN;
  const quantiteValide = Number.isInteger(qte) && qte >= 1 && qte <= stock;
  const prixTexte = prix.replace(",", ".").trim();
  const prixNombre = /^\d+(\.\d{1,2})?$/.test(prixTexte) ? Number(prixTexte) : NaN;
  const prixValide = Number.isFinite(prixNombre) && prixNombre <= 9_999_999_999;
  const ecartPrix = prixValide ? enCentimes(prixNombre) - enCentimes(livre.prixVente) : 0; // en centimes
  const valide = stock > 0 && quantiteValide && prixValide;
  const total = quantiteValide && prixValide ? qte * prixNombre : 0;

  const confirmer = (e: React.FormEvent) => {
    e.preventDefault();
    if (enCours || !valide) return;
    setErreur(null);
    startTransition(async () => {
      const resultat = await vendre(livre.id, String(qte), prixTexte);
      if (resultat.statut === "succes") { onSuccess(resultat); return; }
      if (resultat.stockActuel !== undefined) {
        setStock(resultat.stockActuel);
        setQuantite(String(Math.max(1, Math.min(qte, resultat.stockActuel))));
      }
      setErreur({ cle: resultat.erreur, n: resultat.stockActuel });
    });
  };

  const messageErreur = (e: { cle: CleErreur; n?: number }) =>
    e.cle === "stockInsufficient" ? t("librairie.errors.stockInsufficient", { n: nombre(e.n ?? stock) }) : t(`librairie.errors.${e.cle}`, { n: "" });

  return (
    <Modal show onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true}
      dialogClassName="sm:max-w-[25rem]" aria-labelledby="vente-titre">
      <form noValidate onSubmit={confirmer}>
        <Modal.Header closeButton={!enCours} closeLabel={t("common.close")} className="px-4 py-3">
          <Modal.Title id="vente-titre" className="flex items-center gap-2.5 text-base font-semibold">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#e8f0fb] text-[#2f6fd1]">
              <ShoppingCart className="size-4" aria-hidden="true" />
            </span>
            {t("librairie.sale.title")}
          </Modal.Title>
        </Modal.Header>

        <Modal.Body className="space-y-3 px-4 py-3">
          {/* Le livre vendu */}
          <div className="flex items-center gap-2.5">
            <div className="flex aspect-[3/4] w-9 shrink-0 items-center justify-center overflow-hidden rounded bg-[#eef2ee]">
              {livre.imageUrl
                ? <img src={livre.imageUrl} alt="" className="size-full object-cover" />
                : <BookOpen className="size-4 text-page-subtle" aria-hidden="true" />}
            </div>
            <div className="min-w-0 text-xs leading-5">
              <p className="m-0 truncate text-sm font-semibold text-page-fg">{livre.nom}</p>
              <p className="m-0 text-page-muted">
                <span data-vente-stock={stock}>{t("librairie.sale.inStock", { n: nombre(stock) })}</span>
                <span aria-hidden="true"> · </span>
                {t("librairie.sale.basePrice", { price: montant(livre.prixVente) })}
              </p>
              {contexte && <p className="m-0 text-page-muted" data-vente-contexte>{contexte}</p>}
            </div>
          </div>

          {stock === 0 ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{t("librairie.sale.outOfStock")}</div>
          ) : (
            <>
              {/* Quantité et prix unitaire côte à côte */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="vente-quantite" className="form-label mb-1 text-sm">{t("librairie.sale.quantity")}</label>
                  <Compteur id="vente-quantite" compact valeur={quantite} min={1} max={stock}
                    onChange={(v) => { setQuantite(v); setErreur(null); }} invalide={quantite !== "" && !quantiteValide}
                    libelleMoins={t("librairie.sale.decrease")} libellePlus={t("librairie.sale.increase")} autoFocus disabled={enCours} />
                </div>
                <div>
                  <label htmlFor="vente-prix" className="form-label mb-1 text-sm">{t("librairie.sale.price")}</label>
                  <div dir="ltr" className="relative">
                    <input id="vente-prix" type="text" inputMode="decimal" autoComplete="off" value={prix}
                      onChange={(e) => { setPrix(e.target.value.replace(/[^\d.,]/g, "")); setErreur(null); }}
                      onFocus={(e) => e.target.select()}
                      aria-invalid={!prixValide || undefined} aria-describedby="vente-prix-etat" disabled={enCours}
                      className={`form-control h-10 pe-12 bg-none! font-semibold tabular-nums ${prixValide ? "" : "is-invalid"}`} />
                    <span className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 text-xs text-page-muted">{uniteMonnaie(locale)}</span>
                  </div>
                </div>
              </div>

              {/* Écart avec le prix du livre (remise autorisée, signalée) */}
              <p id="vente-prix-etat" aria-live="polite" data-ecart-prix={ecartPrix < 0 ? "remise" : ecartPrix > 0 ? "hausse" : "egal"}
                className={`m-0 flex min-h-5 items-center gap-1.5 text-xs ${ecartPrix < 0 ? "text-[#9a5b00]" : "text-[#17533a]"}`}>
                {ecartPrix < 0 && <TrendingDown className="size-3.5 shrink-0" aria-hidden="true" />}
                {ecartPrix > 0 && <TrendingUp className="size-3.5 shrink-0" aria-hidden="true" />}
                {ecartPrix < 0 && t("librairie.sale.priceBelow", { diff: montant(-ecartPrix / 100), min: montant(livre.prixVente) })}
                {ecartPrix > 0 && t("librairie.sale.priceAbove", { diff: montant(ecartPrix / 100) })}
              </p>

              {/* Total de la vente, en direct */}
              <div className="flex items-center justify-between gap-3 rounded-lg bg-[#f2f5f2] px-3 py-2.5">
                <div className="min-w-0 text-xs text-page-muted">
                  <p className="m-0 font-medium text-page-fg">{t("librairie.sale.total")}</p>
                  {quantiteValide && prixValide && (
                    <p className="m-0" data-vente-detail>{t("librairie.sale.totalDetail", { q: nombre(qte), price: montant(prixNombre) })}</p>
                  )}
                  {quantiteValide && <p className="m-0">{t("librairie.sale.stockAfter", { n: nombre(stock - qte) })}</p>}
                </div>
                <span className="shrink-0 text-xl font-semibold tabular-nums text-page-fg" data-vente-total={total}>{montant(total)}</span>
              </div>
            </>
          )}

          {erreur && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{messageErreur(erreur)}</div>
          )}
        </Modal.Body>

        <Modal.Footer className="px-4 py-2.5">
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onHide} disabled={enCours}>
            {t("common.cancel")}
          </button>
          <button type="submit" className="btn btn-primary btn-sm inline-flex items-center gap-1.5" disabled={enCours || !valide}>
            {enCours ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
            {enCours ? t("librairie.sale.saving") : t("librairie.sale.confirm")}
          </button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
