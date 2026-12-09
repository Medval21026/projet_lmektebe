"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { BRAND_FULL_NAME_AR, BRAND_NAME } from "@/i18n/brand";
import type { VenteGroupeEnregistree } from "@/lib/livres/vente-groupe-types";
import { formaterMontant } from "@/lib/format/montant";
import { genererPdfVenteGroupe } from "./pdf-vente-groupe";

/**
 * Génère le PDF d'une vente par groupe dans la langue de l'interface
 * (même document pour Ma librairie et l'Entrepôt).
 */
export function useGenererPdfVenteGroupe() {
  const t = useTranslations("groupSale");
  const format = useFormatter();
  const locale = useLocale();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);

  return (v: VenteGroupeEnregistree): Promise<Blob> => genererPdfVenteGroupe({
    vente: v,
    rtl: locale === "ar",
    montant,
    nombre,
    dateTexte: format.dateTime(new Date(v.date), { dateStyle: "long", timeStyle: "short", numberingSystem: "latn" }),
    libelles: {
      marque: locale === "ar" ? BRAND_FULL_NAME_AR : BRAND_NAME,
      marqueSecondaire: locale === "ar" ? null : BRAND_FULL_NAME_AR,
      titre: t("pdf.title"),
      date: t("pdf.date"),
      client: t("pdf.client"),
      telephone: t("pdf.phone"),
      numero: t("pdf.number"),
      livre: t("pdf.book"),
      quantite: t("pdf.quantity"),
      prixUnitaire: t("pdf.unitPrice"),
      total: t("pdf.total"),
      totalGeneral: t("pdf.grandTotal"),
      merci: t("pdf.thanks"),
      page: (n, total) => t("pdf.page", { n: nombre(n), total: nombre(total) }),
    },
  });
}
