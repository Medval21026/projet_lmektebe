"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import Spinner from "react-bootstrap/Spinner";
import { FileText } from "lucide-react";
import { useGenererRapportVenteEntrepot } from "./use-generer-rapport";
import { nomFichierPdf, type ResultatPdf, type VenteGroupeEnregistree } from "@/lib/livres/vente-groupe-types";

/**
 * Historique de l'entrepôt : le rapport PDF d'une vente n'a pas pu être enregistré juste
 * après la vente (réseau…). Ce bouton le génère à nouveau, à partir des lignes
 * ENREGISTRÉES de la vente (prix de la vente, pas les prix actuels), et l'enregistre.
 */
export function GenererPdfVente({ vente, enregistrerPdf }: { vente: VenteGroupeEnregistree; enregistrerPdf: (id: number, form: FormData) => Promise<ResultatPdf> }) {
  const t = useTranslations("entrepot.sales");
  const router = useRouter();
  const genererPdf = useGenererRapportVenteEntrepot();
  const [erreur, setErreur] = useState(false);
  const [enCours, demarrer] = useTransition();

  const generer = () => {
    setErreur(false);
    demarrer(async () => {
      try {
        const fichier = await genererPdf(vente);
        const form = new FormData();
        form.append("pdf", new File([fichier], nomFichierPdf(vente.nomClient), { type: "application/pdf" }));
        const r = await enregistrerPdf(vente.id, form);
        if (r.statut === "succes" || r.erreur === "pdfAlreadySaved") { router.refresh(); return; }
      } catch (e) {
        console.error("PDF vente entrepôt :", e);
      }
      setErreur(true);
    });
  };

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <button type="button" className="btn btn-outline-primary btn-sm inline-flex h-10 items-center gap-2" onClick={generer} disabled={enCours} data-generer-pdf>
        {enCours ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <FileText className="size-4" aria-hidden="true" />}
        {enCours ? t("generatingPdf") : t("generatePdf")}
      </button>
      {erreur && <span className="text-xs text-[#a3302a]" role="alert" data-erreur-pdf>{t("pdfError")}</span>}
    </div>
  );
}
