"use client";

import { useRef, useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Spinner from "react-bootstrap/Spinner";
import { AlertTriangle, Download, ExternalLink, Printer } from "lucide-react";
import { BRAND_FULL_NAME_AR, BRAND_NAME, BRAND_NAME_AR } from "@/i18n/brand";
import { formaterMontant, uniteMonnaie } from "@/lib/format/montant";
import { dateHeureTransfert, nomFichierTransfert, syntheseTransfert, totalLigneTransfert, type TransfertAssocie } from "@/lib/livres/associees-types";
import { genererRapportVenteEntrepot } from "@/components/entrepot/rapport-vente";

type Props = {
  transfert: TransfertAssocie;
  bibliotheque: { nom: string; telephone: string | null };
};

type Action = "ouvrir" | "telecharger" | "imprimer";

/**
 * PDF d'UN transfert : chaque livre avec sa quantité, son prix unitaire et le
 * total de cette quantité ; nombre de livres, d'exemplaires et total de tous les
 * livres. Calculé dans le navigateur à partir des lignes ENREGISTRÉES du transfert
 * (rien n'est stocké). Même mise en page A4 que le rapport de vente par groupe de
 * l'Entrepôt. Comme dans Rapports > Bibliothèques : ouvrir, télécharger, imprimer.
 * Le fichier porte seulement la date de création du transfert.
 */
export function ActionsPdfTransfert({ transfert, bibliotheque }: Props) {
  const t = useTranslations("associees.pdf");
  const th = useTranslations("associees.history");
  const tTypes = useTranslations("common.bookTypes");
  const format = useFormatter();
  const locale = useLocale();
  const [erreur, setErreur] = useState(false);
  const [enCours, setEnCours] = useState<Action | null>(null);
  // Le PDF n'est produit qu'une fois par affichage (même langue), puis réutilisé
  const cache = useRef<{ locale: string; url: string } | null>(null);
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const dateTransfert = dateHeureTransfert(transfert.date);

  const produire = async (): Promise<string> => {
    if (cache.current?.locale === locale) return cache.current.url;
    const blob = await genererRapportVenteEntrepot({
      vente: {
        id: transfert.id,
        reference: dateTransfert,
        date: transfert.date,
        nomClient: bibliotheque.nom,
        telephone: bibliotheque.telephone,
        lignes: transfert.lignes.map((l) => ({ livreId: l.livreEntrepotId, nom: l.livre, type: l.type, quantite: l.quantite, prixUnitaire: l.prixVente, total: totalLigneTransfert(l) })),
        total: syntheseTransfert(transfert.lignes).total,
      },
      rtl: locale === "ar",
      montant: (n) => formaterMontant(n, locale),
      nombre,
      dateVente: dateTransfert,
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
      const url = await produire();
      if (action === "ouvrir") {
        if (onglet) onglet.location.href = url;
        else window.open(url, "_blank");
      } else if (action === "telecharger") {
        const lien = document.createElement("a");
        lien.href = url;
        lien.download = nomFichierTransfert(transfert.date);
        document.body.append(lien);
        lien.click();
        lien.remove();
      } else {
        // Impression : le PDF dans un cadre invisible, puis la boîte d'impression (comme Rapports > Bibliothèques)
        document.getElementById("cadre-impression-transfert")?.remove();
        const cadre = document.createElement("iframe");
        cadre.id = "cadre-impression-transfert";
        cadre.style.cssText = "position:fixed;width:0;height:0;border:0;inset-inline-start:-9999px";
        cadre.src = url;
        cadre.onload = () => { try { cadre.contentWindow?.focus(); cadre.contentWindow?.print(); } catch { window.open(url, "_blank"); } };
        document.body.appendChild(cadre);
      }
    } catch (e) {
      onglet?.close();
      console.error("PDF du transfert :", e);
      setErreur(true);
    } finally {
      setEnCours(null);
    }
  };

  const bouton = "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-card-border bg-white px-3 text-sm font-semibold text-page-fg transition-colors hover:bg-[#f2f5f2] disabled:opacity-60";
  const icone = (action: Action, Icone: typeof Download) =>
    enCours === action ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <Icone className="size-4" aria-hidden="true" />;

  return (
    <div className="flex flex-col gap-1 lg:items-end" data-actions-pdf-transfert={transfert.id}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => agir("ouvrir")} disabled={enCours !== null}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1b5e3b] px-3.5 text-sm font-semibold text-white hover:bg-[#17533a] disabled:opacity-60"
          aria-label={th("openLabel", { date: dateTransfert })} data-ouvrir-pdf-transfert={transfert.id}>
          {icone("ouvrir", ExternalLink)}{th("open")}
        </button>
        <button type="button" className={bouton} onClick={() => agir("telecharger")} disabled={enCours !== null}
          aria-label={th("downloadLabel", { date: dateTransfert })} data-pdf-transfert={transfert.id}>
          {icone("telecharger", Download)}{th("download")}
        </button>
        <button type="button" className={`${bouton} w-10 px-0`} onClick={() => agir("imprimer")} disabled={enCours !== null}
          aria-label={th("print")} title={th("print")} data-imprimer-pdf-transfert={transfert.id}>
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
