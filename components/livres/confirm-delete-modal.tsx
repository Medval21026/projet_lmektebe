"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { TriangleAlert } from "lucide-react";
import type { CleErreur, EtatAction, Livre } from "@/lib/livres/types";

type ConfirmDeleteModalProps = {
  livre: Livre | null;
  supprimer: (id: number) => Promise<EtatAction>;
  onHide: () => void;
  onDeleted: (nom: string) => void;
};

/** Dialogue de confirmation avant suppression. */
export function ConfirmDeleteModal({ livre, supprimer, onHide, onDeleted }: ConfirmDeleteModalProps) {
  const t = useTranslations();
  const [enCours, startTransition] = useTransition();
  const [erreur, setErreur] = useState<CleErreur | null>(null);

  const fermer = () => { if (!enCours) { setErreur(null); onHide(); } };

  const confirmer = () => {
    if (!livre) return;
    setErreur(null);
    startTransition(async () => {
      const resultat = await supprimer(livre.id);
      if (resultat.statut === "succes") onDeleted(resultat.nom);
      else if (resultat.statut === "erreur") setErreur(resultat.erreur ?? "generic");
    });
  };

  return (
    <Modal show={livre !== null} onHide={fermer} centered backdrop={enCours ? "static" : true} aria-describedby="confirm-delete-message">
      <Modal.Header closeButton={!enCours} closeLabel={t("common.close")}>
        <Modal.Title className="text-lg font-semibold">{t("librairie.delete.title")}</Modal.Title>
      </Modal.Header>
      <Modal.Body className="flex gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-700">
          <TriangleAlert className="size-5" aria-hidden="true" />
        </span>
        <div className="space-y-3">
          <p id="confirm-delete-message" className="m-0 text-sm text-page-fg">
            {livre && t("librairie.delete.message", { name: livre.nom })}
          </p>
          {erreur && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
              {t(`librairie.errors.${erreur}`)}
            </div>
          )}
        </div>
      </Modal.Body>
      <Modal.Footer>
        <button type="button" className="btn btn-outline-secondary" onClick={fermer} disabled={enCours}>
          {t("common.cancel")}
        </button>
        <button type="button" className="btn btn-danger inline-flex items-center gap-2" onClick={confirmer} disabled={enCours || erreur === "bookInUse"}>
          {enCours && <Spinner animation="border" size="sm" aria-hidden="true" />}
          {enCours ? t("librairie.delete.deleting") : t("librairie.delete.confirm")}
        </button>
      </Modal.Footer>
    </Modal>
  );
}
