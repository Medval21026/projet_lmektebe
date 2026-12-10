"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { BRAND_FULL_NAME_AR, BRAND_NAME, BRAND_NAME_AR } from "@/i18n/brand";
import { dateHeureFixe, type VenteGroupeEnregistree } from "@/lib/livres/vente-groupe-types";
import { formaterMontant, uniteMonnaie } from "@/lib/format/montant";
import { FUSEAU } from "@/lib/livres/rapports-types";
import { genererRapportVenteEntrepot } from "./rapport-vente";

/** Génère le « Rapport de vente par groupe » de l'Entrepôt dans la langue de l'interface (désigné par sa date). */
export function useGenererRapportVenteEntrepot() {
  const t = useTranslations("entrepot.report");
  const tTypes = useTranslations("common.bookTypes");
  const format = useFormatter();
  const locale = useLocale();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);
  const dateHeure = (d: Date) => format.dateTime(d, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: FUSEAU, numberingSystem: "latn" });

  return (v: VenteGroupeEnregistree): Promise<Blob> => genererRapportVenteEntrepot({
    // Le rapport est désigné par sa date (ni référence VE-…, ni téléphone dans son nom)
    vente: { ...v, reference: dateHeureFixe(v.date) },
    rtl: locale === "ar",
    montant,
    nombre,
    dateVente: dateHeure(new Date(v.date)),
    dateGeneration: dateHeure(new Date()),
    libelles: {
      marque: locale === "ar" ? BRAND_FULL_NAME_AR : BRAND_NAME,
      marqueSecondaire: locale === "ar" ? null : BRAND_FULL_NAME_AR,
      titre: t("title"),
      reference: t("reference"),
      date: t("date"),
      client: t("client"),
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
      totalVente: t("saleTotal"),
      articles: t("items"),
      devise: t("currency"),
      deviseValeur: locale === "ar" ? uniteMonnaie("ar") : `${uniteMonnaie("fr")} (${uniteMonnaie("ar")})`,
      piedMarque: locale === "ar" ? BRAND_NAME_AR : BRAND_NAME,
      generation: t("generatedOn"),
      page: (n, total) => t("page", { n: nombre(n), total: nombre(total) }),
      libelleType: (type) => (type === "petit" || type === "moyen" || type === "grand" ? tTypes(type) : "—"),
    },
  });
}
