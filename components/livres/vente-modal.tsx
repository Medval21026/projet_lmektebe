"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { BookOpen, Check, CircleAlert, CircleCheck, ShoppingCart } from "lucide-react";
import type { CleErreur, Livre, ResultatVente } from "@/lib/livres/types";
import { Compteur } from "./compteur";

type VenteModalProps = {
  livre: Livre;
  /** Server Action de l'espace concerné */
  vendre: (id: number, quantite: string, prix: string) => Promise<ResultatVente>;
  onHide: () => void;
  onSuccess: (resultat: Extract<ResultatVente, { statut: "succes" }>) => void;
};

const enCentimes = (n: number) => Math.round(n * 100);

/**
 * Vente d'un livre : quantité (− / +, bornée par le stock) et prix unitaire modifiable,
 * jamais inférieur au prix de vente du livre. Le serveur revérifie tout avant d'enregistrer.
 */
export function VenteModal({ livre, vendre, onHide, onSuccess }: VenteModalProps) {
  const t = useTranslations();
  const format = useFormatter();
  const [stock, setStock] = useState(livre.stock);
  const [prixMinimum, setPrixMinimum] = useState(livre.prixVente);
  const [quantite, setQuantite] = useState(livre.stock > 0 ? "1" : "0");
  const [prix, setPrix] = useState(livre.prixVente.toFixed(2));
  const [erreur, setErreur] = useState<{ cle: CleErreur; n?: number } | null>(null);
  const [enCours, startTransition] = useTransition();

  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", minimumFractionDigits: 2, maximumFractionDigits: 2, numberingSystem: "latn" });

  const qte = /^\d+$/.test(quantite) ? Number(quantite) : NaN;
  const quantiteValide = Number.isInteger(qte) && qte >= 1 && qte <= stock;
  const prixTexte = prix.replace(",", ".").trim();
  const prixNombre = /^\d+(\.\d{1,2})?$/.test(prixTexte) ? Number(prixTexte) : NaN;
  const prixSaisi = Number.isFinite(prixNombre);
  const prixValide = prixSaisi && enCentimes(prixNombre) >= enCentimes(prixMinimum);
  const valide = stock > 0 && quantiteValide && prixValide;
  const total = quantiteValide && prixSaisi ? qte * prixNombre : 0;

  const confirmer = (e: React.FormEvent) => {
    e.preventDefault();
    if (enCours || !valide) return;
    setErreur(null);
    startTransition(async () => {
      const resultat = await vendre(livre.id, String(qte), prixTexte);
      if (resultat.statut === "succes") { onSuccess(resultat); return; }
      if (resultat.stockActuel !== undefined) {
        setStock(resultat.stockActuel);
        setQuantite(String(Math.min(qte, resultat.stockActuel)));
      }
      if (resultat.prixMinimum !== undefined) setPrixMinimum(resultat.prixMinimum);
      setErreur({ cle: resultat.erreur, n: resultat.stockActuel });
    });
  };

  const messageErreur = (e: { cle: CleErreur; n?: number }) =>
    e.cle === "salePriceTooLow" ? t("librairie.errors.salePriceTooLow", { min: montant(prixMinimum) })
      : e.cle === "stockInsufficient" ? t("librairie.errors.stockInsufficient", { n: nombre(e.n ?? stock) })
        : t(`librairie.errors.${e.cle}`, { min: "", n: "" });

  return (
    <Modal show onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true} aria-labelledby="vente-titre">
      <form noValidate onSubmit={confirmer}>
        <Modal.Header closeButton={!enCours} closeLabel={t("common.close")}>
          <Modal.Title id="vente-titre" className="flex items-center gap-3 text-lg font-semibold">
            <span className="flex size-9 items-center justify-center rounded-lg bg-[#e8f0fb] text-[#2f6fd1]">
              <ShoppingCart className="size-5" aria-hidden="true" />
            </span>
            {t("librairie.sale.title")}
          </Modal.Title>
        </Modal.Header>

        <Modal.Body className="space-y-4">
          {/* Le livre vendu */}
          <div className="flex items-center gap-3 rounded-lg bg-[#f4f6f9] p-2.5">
            <div className="aspect-[3/4] w-12 shrink-0 overflow-hidden rounded-md bg-[#e4e9f0]">
              {livre.imageUrl
                ? <img src={livre.imageUrl} alt="" className="size-full object-cover" />
                : <BookOpen className="m-auto mt-4 size-5 text-page-subtle" aria-hidden="true" />}
            </div>
            <div className="min-w-0 text-sm">
              <p className="m-0 truncate font-semibold text-page-fg">{livre.nom}</p>
              <p className="m-0 text-page-muted">
                <span data-vente-stock={stock}>{t("librairie.sale.inStock", { n: nombre(stock) })}</span>
                <span aria-hidden="true"> · </span>
                {t("librairie.sale.basePrice", { price: montant(prixMinimum) })}
              </p>
            </div>
          </div>

          {stock === 0 ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{t("librairie.sale.outOfStock")}</div>
          ) : (
            <>
              <div>
                <label htmlFor="vente-quantite" className="form-label">{t("librairie.sale.quantity")}</label>
                <div className="w-48 max-w-full">
                  <Compteur id="vente-quantite" valeur={quantite} min={1} max={stock}
                    onChange={(v) => { setQuantite(v); setErreur(null); }} invalide={quantite !== "" && !quantiteValide}
                    libelleMoins={t("librairie.sale.decrease")} libellePlus={t("librairie.sale.increase")} autoFocus disabled={enCours} />
                </div>
              </div>

              <div>
                <label htmlFor="vente-prix" className="form-label">{t("librairie.sale.price")}</label>
                <div dir="ltr" className="relative">
                  <input id="vente-prix" type="text" inputMode="decimal" autoComplete="off" value={prix}
                    onChange={(e) => { setPrix(e.target.value.replace(/[^\d.,]/g, "")); setErreur(null); }}
                    onFocus={(e) => e.target.select()}
                    aria-invalid={!prixValide || undefined} aria-describedby="vente-prix-etat" disabled={enCours}
                    className={`form-control h-11 pe-16 text-lg font-semibold tabular-nums ${prixValide ? "" : "is-invalid"}`} />
                  <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-sm text-page-muted">{t("common.currency")}</span>
                </div>
                {/* Règle du prix, en direct */}
                <p id="vente-prix-etat" aria-live="polite" data-prix-valide={prixValide}
                  className={`m-0 mt-2 flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${prixValide ? "bg-[#e8f5ee] text-[#1d6b43]" : "bg-red-50 text-[#b4342d]"}`}>
                  {prixValide ? <CircleCheck className="size-4 shrink-0" aria-hidden="true" /> : <CircleAlert className="size-4 shrink-0" aria-hidden="true" />}
                  {prixValide ? t("librairie.sale.priceOk", { min: montant(prixMinimum) }) : t("librairie.sale.priceTooLow", { min: montant(prixMinimum) })}
                </p>
              </div>

              <div className="flex items-end justify-between gap-3 border-t border-card-border pt-3">
                <span className="text-sm text-page-muted">
                  {quantiteValide ? t("librairie.sale.stockAfter", { n: nombre(stock - qte) }) : ""}
                </span>
                <span className="text-end">
                  <span className="block text-xs text-page-muted">{t("librairie.sale.total")}</span>
                  <span className="text-xl font-semibold tabular-nums text-page-fg" data-vente-total={total}>{montant(total)}</span>
                </span>
              </div>
            </>
          )}

          {erreur && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{messageErreur(erreur)}</div>
          )}
        </Modal.Body>

        <Modal.Footer>
          <button type="button" className="btn btn-outline-secondary" onClick={onHide} disabled={enCours}>
            {t("common.cancel")}
          </button>
          <button type="submit" className="btn btn-primary inline-flex items-center gap-2" disabled={enCours || !valide}>
            {enCours ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
            {enCours ? t("librairie.sale.saving") : t("librairie.sale.confirm")}
          </button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
