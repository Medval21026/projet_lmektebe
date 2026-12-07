"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { Ban, Info } from "lucide-react";
import type { CleErreurDemande, DemandeClient, ResultatAnnulation } from "@/lib/livres/demandes-types";
import { useFormats } from "./statut-demande";

type AnnulerDemandeModalProps = {
  demande: DemandeClient;
  annuler: (id: number) => Promise<ResultatAnnulation>;
  onHide: () => void;
  onSuccess: (resultat: Extract<ResultatAnnulation, { statut: "succes" }>) => void;
};

/** Confirmation d'annulation (format compact) ; indique où vont les exemplaires déjà achetés. */
export function AnnulerDemandeModal({ demande, annuler, onHide, onSuccess }: AnnulerDemandeModalProps) {
  const t = useTranslations("clientOrders");
  const tc = useTranslations("common");
  const { nombre } = useFormats();
  const [erreur, setErreur] = useState<CleErreurDemande | null>(null);
  const [enCours, startTransition] = useTransition();
  const exemplaires = demande.livre?.stock ?? 0;

  const confirmer = () => {
    setErreur(null);
    startTransition(async () => {
      const r = await annuler(demande.id);
      if (r.statut === "succes") onSuccess(r);
      else setErreur(r.erreur);
    });
  };

  return (
    <Modal show onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true} dialogClassName="sm:max-w-[25rem]"
      aria-labelledby="annuler-titre" aria-describedby="annuler-message">
      <Modal.Header closeButton={!enCours} closeLabel={tc("close")} className="px-4 py-3">
        <Modal.Title id="annuler-titre" className="flex items-center gap-2.5 text-base font-semibold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-red-50 text-[#c2413a]">
            <Ban className="size-4" aria-hidden="true" />
          </span>
          {t("cancel.title")}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body className="space-y-3 px-4 py-3">
        <p id="annuler-message" className="m-0 text-sm leading-6 text-page-fg">{t("cancel.message", { name: demande.nomLivre })}</p>
        {demande.achat && exemplaires > 0 && (
          <p className="m-0 flex items-start gap-1.5 rounded-lg bg-[#f4f6f9] px-3 py-2 text-xs text-page-fg" data-annuler-liberes={exemplaires} data-annuler-cible={demande.livreCommerce ? demande.livreCommerce.id : "nouveau"}>
            <Info className="mt-0.5 size-3.5 shrink-0 text-[#2f6fd1]" aria-hidden="true" />
            {demande.livreCommerce
              ? t("cancel.messageBoughtExisting", { n: nombre(exemplaires), book: demande.livreCommerce.nom })
              : t("cancel.messageBought", { n: nombre(exemplaires) })}
          </p>
        )}
        {erreur && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{t(`errors.${erreur}`)}</div>}
      </Modal.Body>
      <Modal.Footer className="px-4 py-2.5">
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onHide} disabled={enCours}>{t("cancel.keep")}</button>
        <button type="button" className="btn btn-danger btn-sm inline-flex items-center gap-1.5" onClick={confirmer} disabled={enCours || erreur !== null}>
          {enCours ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <Ban className="size-4" aria-hidden="true" />}
          {enCours ? t("cancel.cancelling") : t("cancel.confirm")}
        </button>
      </Modal.Footer>
    </Modal>
  );
}
