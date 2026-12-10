"use client";

import { useRef, useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Spinner from "react-bootstrap/Spinner";
import { AlertTriangle, Download, ExternalLink, Printer } from "lucide-react";
import { BRAND_FULL_NAME_AR, BRAND_NAME, BRAND_NAME_AR } from "@/i18n/brand";
import { formaterMontant, uniteMonnaie } from "@/lib/format/montant";
import { dateHeureTransfert } from "@/lib/livres/associees-types";
import type { LibellesRapport } from "@/components/entrepot/rapport-vente";

type Action = "ouvrir" | "telecharger" | "imprimer";

/** Télécharge un PDF déjà produit (lien temporaire). */
export function telechargerPdf(url: string, nomFichier: string) {
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nomFichier;
  document.body.append(lien);
  lien.click();
  lien.remove();
}

/**
 * Libellés et mise en forme communs aux PDF des Bibliothèques associées (bon de
 * transfert, règlement), dans la langue de l'interface. `espace` : bloc de
 * traductions du document (associees.pdf ou associees.settlement.pdf).
 */
export function useMiseEnFormePdf(espace: "associees.pdf" | "associees.settlement.pdf") {
  const t = useTranslations(espace);
  const tTypes = useTranslations("common.bookTypes");
  const format = useFormatter();
  const locale = useLocale();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);
  const libelles: LibellesRapport = {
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
  };
  return { t, libelles, locale, rtl: locale === "ar", nombre, montant, maintenant: () => dateHeureTransfert(new Date().toISOString()) };
}

type Props = {
  /** Produit le PDF (appelé une seule fois par langue, puis réutilisé) */
  produire: () => Promise<Blob>;
  nomFichier: string;
  /** Document concerné : préfixe des attributs de test (transfert, reglement) */
  type: "transfert" | "reglement";
  id: number;
  /** Libellés accessibles d'« Ouvrir » et « Télécharger » (avec la date du document) */
  libelleOuvrir: string;
  libelleTelecharger: string;
  /** PDF déjà produit (ex. juste après un règlement) : pas de nouveau calcul */
  urlInitiale?: string;
};

/**
 * Ouvrir, télécharger et imprimer un PDF produit dans le navigateur, comme dans
 * Rapports > Bibliothèques (même disposition et mêmes boutons). Rien n'est stocké :
 * le PDF est dessiné à partir des valeurs ENREGISTRÉES du document.
 */
export function ActionsPdf({ produire, nomFichier, type, id, libelleOuvrir, libelleTelecharger, urlInitiale }: Props) {
  const th = useTranslations("associees.history");
  const locale = useLocale();
  const [erreur, setErreur] = useState(false);
  const [enCours, setEnCours] = useState<Action | null>(null);
  const cache = useRef<{ locale: string; url: string } | null>(urlInitiale ? { locale, url: urlInitiale } : null);

  const url = async (): Promise<string> => {
    if (cache.current?.locale === locale) return cache.current.url;
    const blob = await produire();
    if (cache.current) URL.revokeObjectURL(cache.current.url);
    cache.current = { locale, url: URL.createObjectURL(blob) };
    return cache.current.url;
  };

  const agir = async (action: Action) => {
    if (enCours) return;
    setErreur(false);
    setEnCours(action);
    // Ouvrir : l'onglet est créé tout de suite (sinon le navigateur le bloque), le PDF y est chargé ensuite
    const onglet = action === "ouvrir" ? window.open("", "_blank") : null;
    try {
      const adresse = await url();
      if (action === "ouvrir") {
        if (onglet) onglet.location.href = adresse;
        else window.open(adresse, "_blank");
      } else if (action === "telecharger") {
        telechargerPdf(adresse, nomFichier);
      } else {
        // Impression : le PDF dans un cadre invisible, puis la boîte d'impression (comme Rapports > Bibliothèques)
        document.getElementById("cadre-impression-associee")?.remove();
        const cadre = document.createElement("iframe");
        cadre.id = "cadre-impression-associee";
        cadre.style.cssText = "position:fixed;width:0;height:0;border:0;inset-inline-start:-9999px";
        cadre.src = adresse;
        cadre.onload = () => { try { cadre.contentWindow?.focus(); cadre.contentWindow?.print(); } catch { window.open(adresse, "_blank"); } };
        document.body.appendChild(cadre);
      }
    } catch (e) {
      onglet?.close();
      console.error(`PDF (${type}) :`, e);
      setErreur(true);
    } finally {
      setEnCours(null);
    }
  };

  const bouton = "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-card-border bg-white px-3 text-sm font-semibold text-page-fg transition-colors hover:bg-[#f2f5f2] disabled:opacity-60";
  const icone = (action: Action, Icone: typeof Download) =>
    enCours === action ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <Icone className="size-4" aria-hidden="true" />;

  return (
    <div className="flex flex-col gap-1 lg:items-end" {...{ [`data-actions-pdf-${type}`]: id }}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => agir("ouvrir")} disabled={enCours !== null}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1b5e3b] px-3.5 text-sm font-semibold text-white hover:bg-[#17533a] disabled:opacity-60"
          aria-label={libelleOuvrir} {...{ [`data-ouvrir-pdf-${type}`]: id }}>
          {icone("ouvrir", ExternalLink)}{th("open")}
        </button>
        <button type="button" className={bouton} onClick={() => agir("telecharger")} disabled={enCours !== null}
          aria-label={libelleTelecharger} {...{ [`data-pdf-${type}`]: id }}>
          {icone("telecharger", Download)}{th("download")}
        </button>
        <button type="button" className={`${bouton} w-10 px-0`} onClick={() => agir("imprimer")} disabled={enCours !== null}
          aria-label={th("print")} title={th("print")} {...{ [`data-imprimer-pdf-${type}`]: id }}>
          {icone("imprimer", Printer)}
        </button>
      </div>
      {erreur && (
        <span className="inline-flex items-center gap-1 text-xs text-[#a3302a]" role="alert" data-erreur-pdf>
          <AlertTriangle className="size-3.5" aria-hidden="true" />{th("pdfError")}
        </span>
      )}
    </div>
  );
}
