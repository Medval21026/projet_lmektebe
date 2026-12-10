"use client";

import { useState, useTransition } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Spinner from "react-bootstrap/Spinner";
import { FileDown } from "lucide-react";
import { BRAND_FULL_NAME_AR, BRAND_NAME, BRAND_NAME_AR } from "@/i18n/brand";
import { formaterMontant, uniteMonnaie } from "@/lib/format/montant";
import { dateHeureTransfert, nomFichierTransfert, syntheseTransfert, totalLigneTransfert, type TransfertAssocie } from "@/lib/livres/associees-types";
import { genererRapportVenteEntrepot } from "@/components/entrepot/rapport-vente";

type Props = {
  transfert: TransfertAssocie;
  bibliotheque: { nom: string; telephone: string | null };
};

/**
 * Bon de transfert PDF d'UN transfert : chaque livre avec sa quantité, son prix
 * unitaire et le total de cette quantité ; nombre de livres, d'exemplaires et
 * total de tous les livres. Calculé à partir des lignes ENREGISTRÉES du transfert
 * (prix et quantités du jour du transfert). Même mise en page A4 que le rapport de
 * vente par groupe de l'Entrepôt (générateur réutilisé, libellés propres au transfert).
 * Le fichier porte le nom de la bibliothèque et la date de création du transfert.
 */
export function BoutonPdfTransfert({ transfert, bibliotheque }: Props) {
  const t = useTranslations("associees.pdf");
  const th = useTranslations("associees.history");
  const tTypes = useTranslations("common.bookTypes");
  const format = useFormatter();
  const locale = useLocale();
  const [erreur, setErreur] = useState(false);
  const [enCours, demarrer] = useTransition();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });

  const telecharger = () => {
    setErreur(false);
    demarrer(async () => {
      try {
        const blob = await genererRapportVenteEntrepot({
          vente: {
            id: transfert.id,
            reference: transfert.reference,
            date: transfert.date,
            nomClient: bibliotheque.nom,
            telephone: bibliotheque.telephone,
            lignes: transfert.lignes.map((l) => ({ livreId: l.livreEntrepotId, nom: l.livre, type: l.type, quantite: l.quantite, prixUnitaire: l.prixVente, total: totalLigneTransfert(l) })),
            total: syntheseTransfert(transfert.lignes).total,
          },
          rtl: locale === "ar",
          montant: (n) => formaterMontant(n, locale),
          nombre,
          dateVente: dateHeureTransfert(transfert.date),
          dateGeneration: dateHeureTransfert(new Date().toISOString()),
          libelles: {
            marque: locale === "ar" ? BRAND_FULL_NAME_AR : BRAND_NAME,
            marqueSecondaire: locale === "ar" ? null : BRAND_FULL_NAME_AR,
            titre: t("title"),
            reference: t("reference"),
            date: t("date"),
            client: t("library"),
            telephone: t("phone"),
            livresDifferents: t("distinctBooks"),
            quantiteTotale: t("totalQuantity"),
            montantTotal: t("totalAmount"),
            livre: t("book"),
            type: t("type"),
            quantite: t("quantity"),
            prixUnitaire: t("unitPrice"),
            total: t("total"),
            resume: t("summary"),
            totalVente: t("transferTotal"),
            articles: t("items"),
            devise: t("currency"),
            deviseValeur: locale === "ar" ? uniteMonnaie("ar") : `${uniteMonnaie("fr")} (${uniteMonnaie("ar")})`,
            piedMarque: locale === "ar" ? BRAND_NAME_AR : BRAND_NAME,
            generation: t("generatedOn"),
            page: (n, total) => t("page", { n: nombre(n), total: nombre(total) }),
            libelleType: (type) => (type === "petit" || type === "moyen" || type === "grand" ? tTypes(type) : "—"),
          },
        });
        const url = URL.createObjectURL(blob);
        const lien = document.createElement("a");
        lien.href = url;
        lien.download = nomFichierTransfert(bibliotheque.nom, transfert.date);
        document.body.append(lien);
        lien.click();
        lien.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      } catch (e) {
        console.error("PDF du transfert :", e);
        setErreur(true);
      }
    });
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" className="btn btn-outline-primary btn-sm inline-flex h-10 items-center gap-2 whitespace-nowrap" onClick={telecharger} disabled={enCours}
        aria-label={th("pdfLabel", { reference: transfert.reference })} title={th("pdfLabel", { reference: transfert.reference })} data-pdf-transfert={transfert.id}>
        {enCours ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <FileDown className="size-4" aria-hidden="true" />}
        {enCours ? th("pdfGenerating") : th("pdf")}
      </button>
      {erreur && <span className="text-xs text-[#a3302a]" role="alert" data-erreur-pdf>{th("pdfError")}</span>}
    </div>
  );
}
