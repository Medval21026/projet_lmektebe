"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { Info, Trash2 } from "lucide-react";
import type { CleErreurDemande, DemandeClient, ResultatSuppression } from "@/lib/livres/demandes-types";

type SupprimerDemandeModalProps = {
  demande: DemandeClient;
  supprimer: (id: number) => Promise<ResultatSuppression>;
  onHide: () => void;
  onSuccess: (resultat: Extract<ResultatSuppression, { statut: "succes" }>) => void;
};

/** Confirmation de suppression d'une demande Annulée ou Terminée (format compact). */
export function SupprimerDemandeModal({ demande, supprimer, onHide, onSuccess }: SupprimerDemandeModalProps) {
  const t = useTranslations("clientOrders");
  const tc = useTranslations("common");
  const [erreur, setErreur] = useState<CleErreurDemande | null>(null);
  const [enCours, startTransition] = useTransition();

  const confirmer = () => {
    setErreur(null);
    startTransition(async () => {
      const r = await supprimer(demande.id);
      if (r.statut === "succes") onSuccess(r);
      else setErreur(r.erreur);
    });
  };

  return (
    <Modal show onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true} dialogClassName="sm:max-w-[25rem]"
      aria-labelledby="supprimer-demande-titre" aria-describedby="supprimer-demande-message">
      <Modal.Header closeButton={!enCours} closeLabel={tc("close")} className="px-4 py-3">
        <Modal.Title id="supprimer-demande-titre" className="flex items-center gap-2.5 text-base font-semibold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-red-50 text-[#c2413a]">
            <Trash2 className="size-4" aria-hidden="true" />
          </span>
          {t("delete.title")}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body className="space-y-3 px-4 py-3">
        <p id="supprimer-demande-message" className="m-0 text-sm leading-6 text-page-fg">{t("delete.message", { name: demande.nomLivre })}</p>
        {demande.achat && (
          <p className="m-0 flex items-start gap-1.5 rounded-lg bg-[#f2f5f2] px-3 py-2 text-xs text-page-fg">
            <Info className="mt-0.5 size-3.5 shrink-0 text-[#2f6fd1]" aria-hidden="true" />
            {t("delete.info")}
          </p>
        )}
        {erreur && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{t(`errors.${erreur}`)}</div>}
      </Modal.Body>
      <Modal.Footer className="px-4 py-2.5">
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onHide} disabled={enCours}>{t("delete.keep")}</button>
        <button type="button" className="btn btn-danger btn-sm inline-flex items-center gap-1.5" onClick={confirmer} disabled={enCours || erreur !== null} data-confirmer-suppression>
          {enCours ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <Trash2 className="size-4" aria-hidden="true" />}
          {enCours ? t("delete.deleting") : t("delete.confirm")}
        </button>
      </Modal.Footer>
    </Modal>
  );
}
