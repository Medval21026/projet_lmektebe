"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { QUANTITE_MAX, type CleErreur, type Livre, type ResultatQuantite } from "@/lib/livres/types";

type QuantiteModalProps = {
  livre: Livre;
  /** Server Action de l'espace concerné (chaque espace a son propre stock) */
  ajuster: (id: number, quantiteAttendue: number, nouvelle: string) => Promise<ResultatQuantite>;
  onHide: () => void;
  onSuccess: (resultat: Extract<ResultatQuantite, { statut: "succes" }>) => void;
};

/** Modale Bootstrap : fixer la quantité d'un livre (enregistrée comme ajustement de stock). */
export function QuantiteModal({ livre, ajuster, onHide, onSuccess }: QuantiteModalProps) {
  const t = useTranslations();
  const format = useFormatter();
  const [actuelle, setActuelle] = useState(livre.stock);
  const [saisie, setSaisie] = useState(String(livre.stock));
  const [erreur, setErreur] = useState<CleErreur | null>(null);
  const [enCours, startTransition] = useTransition();

  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const valide = /^\d+$/.test(saisie.trim()) && Number(saisie) <= QUANTITE_MAX;
  const delta = valide ? Number(saisie) - actuelle : 0;

  const enregistrer = (e: React.FormEvent) => {
    e.preventDefault();
    if (enCours) return;
    if (!valide) { setErreur("quantityInvalid"); return; }
    setErreur(null);
    startTransition(async () => {
      const resultat = await ajuster(livre.id, actuelle, saisie);
      if (resultat.statut === "succes") { onSuccess(resultat); return; }
      setErreur(resultat.erreur);
      if (resultat.quantiteActuelle !== undefined) setActuelle(resultat.quantiteActuelle);
    });
  };

  return (
    <Modal show onHide={enCours ? undefined : onHide} centered size="sm" backdrop={enCours ? "static" : true} aria-labelledby="quantite-titre">
      <form noValidate onSubmit={enregistrer}>
        <Modal.Header closeButton={!enCours} closeLabel={t("common.close")}>
          <Modal.Title id="quantite-titre" className="text-lg font-semibold">{t("librairie.quantity.title")}</Modal.Title>
        </Modal.Header>

        <Modal.Body className="space-y-4">
          <p className="m-0 line-clamp-2 text-sm font-semibold text-page-fg">{livre.nom}</p>

          <div className="flex items-center justify-between rounded-lg bg-[#f4f6f9] px-3 py-2 text-sm">
            <span className="text-page-muted">{t("librairie.quantity.current")}</span>
            <strong className="text-page-fg" data-quantite-actuelle={actuelle}>{nombre(actuelle)}</strong>
          </div>

          <div>
            <label htmlFor="quantite-nouvelle" className="form-label">{t("librairie.quantity.new")}</label>
            <input
              id="quantite-nouvelle"
              name="quantite"
              type="number"
              inputMode="numeric"
              min={0}
              max={QUANTITE_MAX}
              step={1}
              dir="ltr"
              value={saisie}
              onChange={(e) => { setSaisie(e.target.value); setErreur(null); }}
              className={`form-control ${erreur === "quantityInvalid" ? "is-invalid" : ""}`}
              aria-describedby="quantite-aide"
              autoFocus
              onFocus={(e) => e.target.select()}
            />
            {erreur === "quantityInvalid" && <div className="invalid-feedback">{t("librairie.errors.quantityInvalid")}</div>}
            {valide && delta !== 0 && (
              <p className={`m-0 mt-1 text-sm font-medium ${delta > 0 ? "text-[#1d6b43]" : "text-[#c2413a]"}`} data-delta={delta}>
                {t("librairie.quantity.difference", { delta: `${delta > 0 ? "+" : "−"}${nombre(Math.abs(delta))}` })}
              </p>
            )}
            <div id="quantite-aide" className="form-text">{t("librairie.quantity.hint")}</div>
          </div>

          {erreur && erreur !== "quantityInvalid" && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
              {t(`librairie.errors.${erreur}`)}
            </div>
          )}
        </Modal.Body>

        <Modal.Footer>
          <button type="button" className="btn btn-outline-secondary" onClick={onHide} disabled={enCours}>
            {t("common.cancel")}
          </button>
          <button type="submit" className="btn btn-primary inline-flex items-center gap-2" disabled={enCours}>
            {enCours && <Spinner animation="border" size="sm" aria-hidden="true" />}
            {enCours ? t("librairie.quantity.saving") : t("librairie.quantity.save")}
          </button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
