"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { BookOpen, Trash2 } from "lucide-react";
import type { CleErreur, EtatAction, Livre } from "@/lib/livres/types";

type ConfirmDeleteModalProps = {
  livre: Livre | null;
  supprimer: (id: number) => Promise<EtatAction>;
  onHide: () => void;
  onDeleted: (nom: string) => void;
};

/** Dialogue de confirmation avant suppression (format compact, comme la vente et la quantité). */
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
    <Modal show={livre !== null} onHide={fermer} centered backdrop={enCours ? "static" : true}
      dialogClassName="sm:max-w-[25rem]" aria-labelledby="confirm-delete-titre" aria-describedby="confirm-delete-message">
      <Modal.Header closeButton={!enCours} closeLabel={t("common.close")} className="px-4 py-3">
        <Modal.Title id="confirm-delete-titre" className="flex items-center gap-2.5 text-base font-semibold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-red-50 text-[#c2413a]">
            <Trash2 className="size-4" aria-hidden="true" />
          </span>
          {t("librairie.delete.title")}
        </Modal.Title>
      </Modal.Header>

      <Modal.Body className="space-y-3 px-4 py-3">
        {livre && (
          <div className="flex items-center gap-2.5">
            <div className="flex aspect-[3/4] w-9 shrink-0 items-center justify-center overflow-hidden rounded bg-[#eef2ee]">
              {livre.imageUrl
                ? <img src={livre.imageUrl} alt="" className="size-full object-cover" />
                : <BookOpen className="size-4 text-page-subtle" aria-hidden="true" />}
            </div>
            <p id="confirm-delete-message" className="m-0 text-sm leading-6 text-page-fg">
              {t("librairie.delete.message", { name: livre.nom })}
            </p>
          </div>
        )}
        {livre?.ajoutGroupe && (
          <p className="m-0 rounded-lg bg-[#fff6e0] px-3 py-2 text-xs leading-5 text-[#7a5600]" data-note-ajout-groupe>
            {t("librairie.delete.groupNote")}
          </p>
        )}
        {erreur && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
            {t(`librairie.errors.${erreur}`)}
          </div>
        )}
      </Modal.Body>

      <Modal.Footer className="px-4 py-2.5">
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={fermer} disabled={enCours}>
          {t("common.cancel")}
        </button>
        <button type="button" className="btn btn-danger btn-sm inline-flex items-center gap-1.5" onClick={confirmer} disabled={enCours || erreur === "bookInUse" || erreur === "bookSold"}>
          {enCours ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <Trash2 className="size-4" aria-hidden="true" />}
          {enCours ? t("librairie.delete.deleting") : t("librairie.delete.confirm")}
        </button>
      </Modal.Footer>
    </Modal>
  );
}
