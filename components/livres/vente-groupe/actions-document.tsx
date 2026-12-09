"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { Download, ExternalLink, FileX, Printer, X } from "lucide-react";
import type { ResultatRetrait } from "@/lib/livres/vente-groupe-types";
import { imprimerPdf, urlPdf, urlTelechargement } from "./imprimer";

/**
 * Consulter, télécharger, imprimer ou retirer (x) un PDF de l'historique des paiements.
 * Le retrait demande une confirmation ; la vente elle-même reste enregistrée.
 * Entrepôt : `base` = /entrepot/ventes et pas de retrait (`retirer` absent).
 */
export function ActionsDocument({ id, nom, retirer, base }: { id: number; nom: string; retirer?: (id: number) => Promise<ResultatRetrait>; base?: string }) {
  const t = useTranslations("payments");
  const router = useRouter();
  const [confirmation, setConfirmation] = useState(false);
  const [erreur, setErreur] = useState<"notFound" | "generic" | null>(null);
  const [enCours, demarrer] = useTransition();
  const bouton = "btn btn-light flex size-10 shrink-0 items-center justify-center rounded-xl p-0";

  const fermer = () => { if (!enCours) { setConfirmation(false); setErreur(null); } };
  const confirmer = () => {
    setErreur(null);
    if (!retirer) return;
    demarrer(async () => {
      const r = await retirer(id);
      if (r.statut === "succes") { setConfirmation(false); router.refresh(); }
      else setErreur(r.erreur);
    });
  };

  return (
    <div className="flex shrink-0 gap-2">
      <a href={urlPdf(id, base)} target="_blank" rel="noopener" className={bouton} aria-label={t("open", { name: nom })} title={t("open", { name: nom })} data-ouvrir>
        <ExternalLink className="size-4" aria-hidden="true" />
      </a>
      <a href={urlTelechargement(id, base)} className={bouton} aria-label={t("download", { name: nom })} title={t("download", { name: nom })} data-telecharger>
        <Download className="size-4" aria-hidden="true" />
      </a>
      <button type="button" className={bouton} onClick={() => imprimerPdf(urlPdf(id, base))} aria-label={t("print", { name: nom })} title={t("print", { name: nom })} data-imprimer>
        <Printer className="size-4" aria-hidden="true" />
      </button>
      {retirer && <button type="button" className={`${bouton} border-[#f0c7c4]! text-[#b23b31] hover:bg-red-50 hover:text-[#8a2621]`} onClick={() => setConfirmation(true)}
        aria-label={t("remove", { name: nom })} title={t("remove", { name: nom })} data-retirer>
        <X className="size-4" aria-hidden="true" />
      </button>}

      {retirer && <Modal show={confirmation} onHide={fermer} centered backdrop={enCours ? "static" : true} dialogClassName="sm:max-w-[25rem]"
        aria-labelledby={`retrait-titre-${id}`} aria-describedby={`retrait-message-${id}`}>
        <Modal.Header closeButton={!enCours} closeLabel={t("cancel")} className="px-4 py-3">
          <Modal.Title id={`retrait-titre-${id}`} className="flex items-center gap-2.5 text-base font-semibold">
            <span className="flex size-8 items-center justify-center rounded-lg bg-red-50 text-[#c2413a]">
              <FileX className="size-4" aria-hidden="true" />
            </span>
            {t("removeTitle")}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="space-y-2 px-4 py-3 text-sm" data-confirmation-retrait>
          <p id={`retrait-message-${id}`} className="m-0 text-page-fg">{t.rich("removeMessage", { name: nom, b: (c) => <strong><bdi>{c}</bdi></strong> })}</p>
          <p className="m-0 text-page-muted">{t("removeNote")}</p>
          {erreur && <p className="m-0 rounded-md bg-red-50 px-3 py-2 text-[#a3302a]" role="alert" data-erreur-retrait>{t(`removeErrors.${erreur}`)}</p>}
        </Modal.Body>
        <Modal.Footer className="gap-2 px-4 py-3">
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={fermer} disabled={enCours}>{t("cancel")}</button>
          <button type="button" className="btn btn-danger btn-sm inline-flex items-center gap-2" onClick={confirmer} disabled={enCours} data-confirmer-retrait>
            {enCours && <Spinner animation="border" size="sm" aria-hidden="true" />}
            {enCours ? t("removing") : t("removeConfirm")}
          </button>
        </Modal.Footer>
      </Modal>}
    </div>
  );
}
