"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { ArrowDown, ArrowUp, Check, Layers, PackagePlus } from "lucide-react";
import { QUANTITE_MAX, type CleErreur, type Livre, type ResultatQuantite } from "@/lib/livres/types";
import { Compteur } from "./compteur";

type QuantiteModalProps = {
  livre: Livre;
  /** Server Action de l'espace concerné (chaque espace a son propre stock) */
  ajuster: (id: number, quantiteAttendue: number, nouvelle: string) => Promise<ResultatQuantite>;
  onHide: () => void;
  onSuccess: (resultat: Extract<ResultatQuantite, { statut: "succes" }>, ecart: number) => void;
};

/**
 * Ajustement de la quantité : écart à ajouter (ou retirer) avec − / +, aperçu en direct
 * (+5, nouvelle quantité 505) avant d'appliquer. Enregistré comme mouvement d'ajustement.
 */
export function QuantiteModal({ livre, ajuster, onHide, onSuccess }: QuantiteModalProps) {
  const t = useTranslations();
  const format = useFormatter();
  const [actuelle, setActuelle] = useState(livre.stock);
  const [saisie, setSaisie] = useState("0");
  const [erreur, setErreur] = useState<CleErreur | null>(null);
  const [enCours, startTransition] = useTransition();

  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const entier = /^[+-]?\d+$/.test(saisie.trim());
  const ecart = entier ? Number(saisie) : 0;
  const nouvelle = actuelle + ecart;
  const negative = entier && nouvelle < 0;
  const tropGrande = nouvelle > QUANTITE_MAX;
  const valide = entier && !negative && !tropGrande && ecart !== 0;
  const ecartTexte = `${ecart > 0 ? "+" : ecart < 0 ? "−" : ""}${nombre(Math.abs(ecart))}`;

  const appliquer = (e: React.FormEvent) => {
    e.preventDefault();
    if (enCours || !valide) return;
    setErreur(null);
    startTransition(async () => {
      const resultat = await ajuster(livre.id, actuelle, String(nouvelle));
      if (resultat.statut === "succes") { onSuccess(resultat, ecart); return; }
      setErreur(resultat.erreur);
      if (resultat.quantiteActuelle !== undefined) setActuelle(resultat.quantiteActuelle);
    });
  };

  return (
    <Modal show onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true} aria-labelledby="quantite-titre">
      <form noValidate onSubmit={appliquer}>
        <Modal.Header closeButton={!enCours} closeLabel={t("common.close")}>
          <Modal.Title id="quantite-titre" className="flex items-center gap-3 text-lg font-semibold">
            <span className="flex size-9 items-center justify-center rounded-lg bg-[#efeafc] text-[#5b3fc4]">
              <PackagePlus className="size-5" aria-hidden="true" />
            </span>
            {t("librairie.quantity.title")}
          </Modal.Title>
        </Modal.Header>

        <Modal.Body className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-lg bg-[#f4f6f9] px-3 py-2 text-sm">
            <span className="min-w-0 truncate font-medium text-page-fg">{livre.nom}</span>
            <span className="shrink-0 text-page-muted">
              {t("librairie.quantity.current")} : <strong className="text-page-fg" data-quantite-actuelle={actuelle}>{nombre(actuelle)}</strong>
            </span>
          </div>

          <div>
            <label htmlFor="quantite-ecart" className="form-label">{t("librairie.quantity.delta")}</label>
            <div className="flex items-center gap-3">
              <div className="w-48 max-w-full">
                <Compteur id="quantite-ecart" valeur={saisie} signe min={-actuelle} max={QUANTITE_MAX - actuelle}
                  onChange={(v) => { setSaisie(v); setErreur(null); }} invalide={negative || tropGrande}
                  libelleMoins={t("librairie.quantity.decrease")} libellePlus={t("librairie.quantity.increase")}
                  describedBy="quantite-apercu" autoFocus disabled={enCours} />
              </div>
              {/* Aperçu en direct de l'écart */}
              <span data-ecart={ecart} aria-hidden="true"
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-base font-semibold tabular-nums ${
                  ecart > 0 ? "bg-[#e8f5ee] text-[#1d6b43]" : ecart < 0 ? "bg-red-50 text-[#b4342d]" : "bg-[#eef1f5] text-page-muted"}`}>
                {ecart > 0 && <ArrowUp className="size-4" aria-hidden="true" />}
                {ecart < 0 && <ArrowDown className="size-4" aria-hidden="true" />}
                <span dir="ltr">{ecartTexte}</span>
              </span>
            </div>
            <p id="quantite-apercu" className={`m-0 mt-2 flex items-center gap-2 text-sm ${negative ? "text-[#b4342d]" : "text-page-fg"}`} aria-live="polite">
              <Layers className="size-4 shrink-0 text-[#2f6fd1]" aria-hidden="true" />
              {negative ? t("librairie.quantity.negative") : <span data-nouvelle-quantite={nouvelle}>{t("librairie.quantity.newQuantity", { n: nombre(nouvelle) })}</span>}
            </p>
            <div className="form-text">{t("librairie.quantity.hint")}</div>
          </div>

          {erreur && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
              {t(`librairie.errors.${erreur}`)}
            </div>
          )}
        </Modal.Body>

        <Modal.Footer>
          <button type="button" className="btn btn-outline-secondary" onClick={onHide} disabled={enCours}>
            {t("common.cancel")}
          </button>
          <button type="submit" className="btn btn-primary inline-flex items-center gap-2" disabled={enCours || !valide}>
            {enCours ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
            {enCours ? t("librairie.quantity.saving") : t("librairie.quantity.apply")}
          </button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
