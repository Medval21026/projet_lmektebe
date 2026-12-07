"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { Info, PackageOpen } from "lucide-react";
import type { CleErreurDemande, DemandeClient, ResultatLiberation } from "@/lib/livres/demandes-types";
import { useFormats } from "./statut-demande";

type LibererResteModalProps = {
  demande: DemandeClient;
  liberer: (id: number) => Promise<ResultatLiberation>;
  onHide: () => void;
  onSuccess: (resultat: Extract<ResultatLiberation, { statut: "succes" }>) => void;
};

/**
 * Confirmation « Libérer le reste » (format compact) : les exemplaires encore réservés
 * vont dans « Les livres de commerce » — ajoutés au livre du même nom s'il existe.
 */
export function LibererResteModal({ demande, liberer, onHide, onSuccess }: LibererResteModalProps) {
  const t = useTranslations("clientOrders");
  const { nombre } = useFormats();
  const tc = useTranslations("common");
  const [erreur, setErreur] = useState<CleErreurDemande | null>(null);
  const [enCours, startTransition] = useTransition();
  const restants = demande.livre?.stock ?? 0;
  const cible = demande.livreCommerce;

  const confirmer = () => {
    setErreur(null);
    startTransition(async () => {
      const r = await liberer(demande.id);
      if (r.statut === "succes") onSuccess(r);
      else setErreur(r.erreur);
    });
  };

  return (
    <Modal show onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true} dialogClassName="sm:max-w-[25rem]"
      aria-labelledby="liberer-titre" aria-describedby="liberer-message">
      <Modal.Header closeButton={!enCours} closeLabel={tc("close")} className="px-4 py-3">
        <Modal.Title id="liberer-titre" className="flex items-center gap-2.5 text-base font-semibold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-[#fff4e0] text-[#a45f00]">
            <PackageOpen className="size-4" aria-hidden="true" />
          </span>
          {t("release.title")}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body className="space-y-3 px-4 py-3">
        <p id="liberer-message" className="m-0 text-sm leading-6 text-page-fg" data-liberer-restants={restants}>
          {t("release.message", { name: demande.nomLivre, sold: nombre(demande.quantiteVendue), requested: nombre(demande.quantiteDemandee), n: nombre(restants) })}
        </p>
        <p className="m-0 flex items-start gap-1.5 rounded-lg bg-[#f4f6f9] px-3 py-2 text-xs text-page-fg" data-liberer-cible={cible ? cible.id : "nouveau"}>
          <Info className="mt-0.5 size-3.5 shrink-0 text-[#2f6fd1]" aria-hidden="true" />
          <span>
            {cible ? t("release.messageExisting", { book: cible.nom, stock: nombre(cible.stock) }) : t("release.messageNew")}
            {" "}{t("release.closeInfo")}
          </span>
        </p>
        {erreur && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{t(`errors.${erreur}`)}</div>}
      </Modal.Body>
      <Modal.Footer className="px-4 py-2.5">
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onHide} disabled={enCours}>{t("release.keep")}</button>
        <button type="button" className="btn btn-primary btn-sm inline-flex items-center gap-1.5" onClick={confirmer} disabled={enCours || erreur !== null} data-confirmer-liberation>
          {enCours ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <PackageOpen className="size-4" aria-hidden="true" />}
          {enCours ? t("release.releasing") : t("release.confirm")}
        </button>
      </Modal.Footer>
    </Modal>
  );
}
