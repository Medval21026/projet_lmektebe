"use client";

import { useTranslations } from "next-intl";
import { Download, ExternalLink, Printer } from "lucide-react";
import { imprimerPdf } from "../vente-groupe/imprimer";
import { urlRapport, urlTelechargementRapport } from "./urls";

/** Consulter, télécharger ou imprimer un rapport (aucune suppression : les rapports sont conservés). */
export function ActionsRapport({ id, nom }: { id: number; nom: string }) {
  const t = useTranslations("reports");
  const bouton = "btn btn-light btn-sm flex size-8 shrink-0 items-center justify-center p-0";
  return (
    <div className="flex shrink-0 gap-1">
      <a href={urlRapport(id)} target="_blank" rel="noopener" className={bouton} aria-label={t("open", { name: nom })} title={t("open", { name: nom })} data-ouvrir>
        <ExternalLink className="size-4" aria-hidden="true" />
      </a>
      <a href={urlTelechargementRapport(id)} className={bouton} aria-label={t("download", { name: nom })} title={t("download", { name: nom })} data-telecharger>
        <Download className="size-4" aria-hidden="true" />
      </a>
      <button type="button" className={bouton} onClick={() => imprimerPdf(urlRapport(id))} aria-label={t("print", { name: nom })} title={t("print", { name: nom })} data-imprimer>
        <Printer className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
