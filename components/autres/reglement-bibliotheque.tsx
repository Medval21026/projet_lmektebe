"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { AlertTriangle, CalendarClock, CheckCircle2, Download, ExternalLink, HandCoins, History } from "lucide-react";
import { BRAND_FULL_NAME_AR, BRAND_NAME } from "@/i18n/brand";
import { FUSEAU } from "@/lib/livres/rapports-types";
import {
  REGLEMENT_PDF_TAILLE_MAX,
  joursDepuis,
  nomFichierReglement,
  nomReglement,
  type ApercuReglement,
  type CleErreurReglement,
  type Reglement,
} from "@/lib/livres/reglements-types";
import { formaterMontant } from "@/lib/format/montant";
import {
  apercuReglementAction,
  enregistrerPdfReglementAction,
  faireReglementAction,
  preparerEnvoiPdfReglementAction,
} from "@/app/bibliotheques/actions";
import { genererPdfReglement } from "./pdf-reglement";

/** Adresses du PDF d'un règlement (servi par l'application : le bucket est privé) */
export const urlPdfReglement = (bibliothequeId: number, id: number, telecharger = false) =>
  `/bibliotheques/${bibliothequeId}/reglements/${id}/pdf${telecharger ? "?telecharger=1" : ""}`;

/**
 * Dessine le PDF d'un règlement, l'envoie au bucket privé, le rattache au
 * règlement et le télécharge sur l'appareil. Le règlement est déjà enregistré :
 * un échec ici ne l'annule pas (le PDF peut être généré depuis l'historique).
 */
export function useProduirePdfReglement() {
  const t = useTranslations("autres.settlement");
  const format = useFormatter();
  const locale = useLocale();
  const nombre = useCallback((n: number) => format.number(n, { numberingSystem: "latn" }), [format]);
  const montant = useCallback((n: number) => formaterMontant(n, locale), [locale]);

  return useCallback(async (r: Reglement): Promise<CleErreurReglement | null> => {
    const jour = (iso: string) => format.dateTime(new Date(iso), { day: "2-digit", month: "2-digit", year: "numeric", timeZone: FUSEAU, numberingSystem: "latn" });
    const dateHeure = (d: Date | string) => format.dateTime(new Date(d), { dateStyle: "long", timeStyle: "short", timeZone: FUSEAU, numberingSystem: "latn" });
    const nom = nomFichierReglement(r.debut, r.fin);
    let pdf: Blob;
    try {
      pdf = await genererPdfReglement({
        reglement: r,
        rtl: locale === "ar",
        montant,
        nombre,
        libelles: {
          marque: locale === "ar" ? BRAND_FULL_NAME_AR : BRAND_NAME,
          marqueSecondaire: locale === "ar" ? null : BRAND_FULL_NAME_AR,
          titre: t("pdf.title"),
          bibliotheque: t("pdf.library", { name: r.bibliotheque }),
          periode: t("pdf.period", { start: jour(r.debut), end: jour(r.fin) }),
          jours: t("pdf.days", { days: t("days", { n: r.jours, formatted: nombre(r.jours) }) }),
          generation: t("pdf.generated", { id: nombre(r.id), settled: dateHeure(r.fin), date: dateHeure(new Date()) }),
          resume: t("pdf.summary"),
          quantite: t("quantity"),
          totalVentes: t("totalSales"),
          commission: t("commission"),
          part: t("part"),
          detail: t("pdf.detail"),
          numero: t("pdf.number"),
          livre: t("pdf.book"),
          quantiteColonne: t("pdf.quantityColumn"),
          prixColonne: t("pdf.priceColumn"),
          totalVentesColonne: t("pdf.salesColumn"),
          commissionColonne: t("pdf.commissionColumn"),
          partColonne: t("pdf.partColumn"),
          total: t("pdf.total"),
          pied: `${BRAND_NAME} · ${r.bibliotheque} · ${nom.slice(0, -4)}`,
          page: (n, total) => t("pdf.page", { n: nombre(n), total: nombre(total) }),
        },
      }, nom.slice(0, -4));
    } catch (e) {
      console.error("PDF règlement :", e);
      return "pdfGeneration";
    }
    if (pdf.size > REGLEMENT_PDF_TAILLE_MAX) return "pdfTooLarge";

    // Conservation : envoi direct au bucket privé, puis vérification côté serveur
    const envoi = await preparerEnvoiPdfReglementAction(r.bibliothequeId, r.id).catch(() => null);
    const televerse = envoi?.statut === "succes"
      ? await fetch(envoi.url, { method: "PUT", headers: { "content-type": "application/pdf", "x-upsert": "true" }, body: pdf }).catch(() => null)
      : null;
    const enregistre = televerse?.ok ? await enregistrerPdfReglementAction(r.bibliothequeId, r.id).catch(() => null) : null;

    // Téléchargement sur l'appareil, sous le nom Reglement_AAAA-MM-JJ_AAAA-MM-JJ.pdf :
    // depuis le serveur (fichier enregistré, réponse « attachment ») ; sinon, la copie
    // dessinée ici, pour que le PDF soit toujours obtenu.
    const lien = document.createElement("a");
    lien.download = nom;
    lien.rel = "noopener";
    const local = enregistre?.statut !== "succes";
    lien.href = local ? URL.createObjectURL(pdf) : urlPdfReglement(r.bibliothequeId, r.id, true);
    lien.style.display = "none";
    document.body.appendChild(lien);
    lien.click();
    lien.remove();
    if (local) setTimeout(() => URL.revokeObjectURL(lien.href), 60_000);

    if (envoi?.statut !== "succes") return envoi?.erreur ?? "generic";
    if (!televerse?.ok) return televerse?.status === 413 ? "pdfTooLarge" : "generic";
    if (enregistre?.statut !== "succes") return enregistre?.erreur ?? "generic";
    return null;
  }, [format, locale, montant, nombre, t]);
}

type Props = {
  bibliothequeId: number;
  /** Début de la période en cours (dernier règlement, ou création) */
  debut: string;
  premier: boolean;
  /** Jours écoulés, calculés par le serveur (évite un écart au premier affichage) */
  jours: number;
  /** Règlements déjà enregistrés (lien vers l'historique) */
  nombreReglements: number;
};

type Etat =
  | { etat: "repos" }
  | { etat: "calcul" }
  | { etat: "confirmation"; apercu: ApercuReglement; avertissement?: CleErreurReglement }
  | { etat: "reglement"; apercu: ApercuReglement }
  | { etat: "pdf"; nom: string }
  | { etat: "succes"; id: number; nom: string; erreurPdf: CleErreurReglement | null }
  | { etat: "erreur"; cle: CleErreurReglement };

/**
 * « Faire le règlement » (carte Finances d'une bibliothèque) : compteur de jours
 * depuis le dernier règlement (ou la création), mis à jour chaque jour sans
 * recharger, et bouton qui ouvre la confirmation (dates, jours, totaux).
 * « Annuler » ne change rien ; « Confirmer » enregistre le règlement (base,
 * une transaction), puis génère le PDF.
 */
export function ReglementBibliotheque({ bibliothequeId, debut, premier, jours: joursServeur, nombreReglements }: Props) {
  const t = useTranslations("autres.settlement");
  const format = useFormatter();
  const locale = useLocale();
  const router = useRouter();
  const id = useId();
  const produirePdf = useProduirePdfReglement();
  const [jours, setJours] = useState(joursServeur);
  const [etat, setEtat] = useState<Etat>({ etat: "repos" });

  // Compteur dynamique : recalculé depuis la date enregistrée (heure de Nouakchott)
  useEffect(() => {
    const maj = () => setJours(joursDepuis(debut));
    maj();
    const minuterie = setInterval(maj, 60_000);
    return () => clearInterval(minuterie);
  }, [debut]);

  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);
  const date = (iso: string) => format.dateTime(new Date(iso), { day: "2-digit", month: "2-digit", year: "numeric", timeZone: FUSEAU, numberingSystem: "latn" });
  const heure = (iso: string) => format.dateTime(new Date(iso), { hour: "2-digit", minute: "2-digit", timeZone: FUSEAU, numberingSystem: "latn" });
  const occupe = ["calcul", "reglement", "pdf"].includes(etat.etat);

  const ouvrir = async () => {
    if (occupe) return;
    setEtat({ etat: "calcul" });
    const r = await apercuReglementAction(bibliothequeId).catch(() => null);
    if (r?.statut !== "succes") { setEtat({ etat: "erreur", cle: r?.erreur ?? "generic" }); return; }
    setEtat({ etat: "confirmation", apercu: r.apercu });
  };

  const confirmer = async (apercu: ApercuReglement) => {
    if (apercu.derniereLigne === null) return;
    setEtat({ etat: "reglement", apercu });
    const r = await faireReglementAction(bibliothequeId, apercu.derniereLigne, apercu.totalVentes).catch(() => null);
    if (!r) { setEtat({ etat: "confirmation", apercu, avertissement: "generic" }); return; }
    if (r.statut === "erreur") {
      // Ventes changées entre-temps : nouveaux montants à confirmer
      if (r.erreur === "changed" && r.apercu) { setEtat({ etat: "confirmation", apercu: r.apercu, avertissement: "changed" }); return; }
      if (r.erreur === "alreadySettled") router.refresh();
      setEtat({ etat: "erreur", cle: r.erreur });
      return;
    }
    const nom = nomReglement(r.reglement.debut, r.reglement.fin);
    setEtat({ etat: "pdf", nom });
    const erreurPdf = await produirePdf(r.reglement);
    setEtat({ etat: "succes", id: r.reglement.id, nom, erreurPdf });
    router.refresh();
  };

  const apercu = etat.etat === "confirmation" || etat.etat === "reglement" ? etat.apercu : null;
  const libelleBouton = { calcul: t("computing"), reglement: t("settling"), pdf: t("generating") }[etat.etat as "calcul"] ?? t("button");

  const Info = ({ libelle, valeur, detail, attribut }: { libelle: string; valeur: string; detail?: string; attribut: string }) => (
    <div className="rounded-xl bg-[#f4f6f3] px-3.5 py-3" data-apercu={attribut}>
      <dt className="text-xs font-medium text-page-muted">{libelle}</dt>
      <dd className="m-0 mt-1 text-base font-bold tabular-nums text-page-fg" data-valeur>{valeur}</dd>
      {detail && <dd className="m-0 text-xs text-page-muted">{detail}</dd>}
    </div>
  );

  return (
    <div className="space-y-2" data-reglement-bibliotheque>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Compteur : jours depuis le dernier règlement (ou la création) */}
        <div className="flex items-center gap-2.5" data-compteur-jours={jours}>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#fbf1dc] text-[#7a5200]">
            <CalendarClock className="size-5" aria-hidden="true" />
          </span>
          <div className="leading-tight">
            <p className="m-0 text-lg font-bold tabular-nums text-page-fg" data-jours>{t("days", { n: jours, formatted: nombre(jours) })}</p>
            <p className="m-0 text-xs text-page-muted">{premier ? t("counterFirst") : t("counterLast")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Historique : carte de cette bibliothèque dans Rapports > Bibliothèques */}
          <a href={`/rapports?source=autres#bibliotheque-${bibliothequeId}`} className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-card-border bg-white px-3 text-sm font-semibold text-page-fg no-underline hover:bg-[#f2f5f2]" data-lien-historique={nombreReglements}>
            <History className="size-4" aria-hidden="true" />{t("historyLink", { n: nombreReglements, formatted: nombre(nombreReglements) })}
          </a>
          <button type="button" className="btn btn-primary inline-flex h-11 items-center gap-2" onClick={ouvrir} disabled={occupe} data-faire-reglement>
            {occupe ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <HandCoins className="size-5" aria-hidden="true" />}
            {libelleBouton}
          </button>
        </div>
      </div>

      <div className="text-sm" role="status" aria-live="polite">
        {etat.etat === "succes" && (
          <div className="space-y-1" data-succes-reglement>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#17533a]">
              <span className="inline-flex items-center gap-1.5 font-medium"><CheckCircle2 className="size-4" aria-hidden="true" />{t.rich("success", { name: etat.nom, b: (c) => <bdi dir="ltr" className="font-semibold">{c}</bdi> })}</span>
              {!etat.erreurPdf && (
                <>
                  <a href={urlPdfReglement(bibliothequeId, etat.id)} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-[#17533a] underline-offset-2 hover:underline">
                    <ExternalLink className="size-3.5" aria-hidden="true" />{t("open")}
                  </a>
                  <a href={urlPdfReglement(bibliothequeId, etat.id, true)} download className="inline-flex items-center gap-1 text-[#17533a] underline-offset-2 hover:underline">
                    <Download className="size-3.5" aria-hidden="true" />{t("download")}
                  </a>
                </>
              )}
            </span>
            {etat.erreurPdf && (
              <span className="flex items-center gap-1.5 text-[#7a5200]" data-erreur-pdf-reglement={etat.erreurPdf}>
                <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />{t(`errors.${etat.erreurPdf}`)} {t("savedWithoutPdf")}
              </span>
            )}
          </div>
        )}
        {etat.etat === "erreur" && (
          <span className="inline-flex items-center gap-1.5 text-[#a3302a]" data-erreur-reglement={etat.cle}>
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />{t(`errors.${etat.cle}`)}
          </span>
        )}
      </div>

      {/* Confirmation : « Annuler » ferme sans rien enregistrer */}
      <Modal show={!!apercu} onHide={() => { if (etat.etat !== "reglement") setEtat({ etat: "repos" }); }} centered
        backdrop={etat.etat === "reglement" ? "static" : true} keyboard={etat.etat !== "reglement"} aria-labelledby={`${id}-titre`}>
        <Modal.Header closeButton={etat.etat !== "reglement"} closeLabel={t("cancel")} className="px-4 py-3">
          <Modal.Title id={`${id}-titre`} className="flex items-center gap-2.5 text-base font-semibold">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#e8f1eb] text-[#17533a]">
              <HandCoins className="size-4" aria-hidden="true" />
            </span>
            {t("confirmTitle")}
          </Modal.Title>
        </Modal.Header>
        {apercu && (
          <Modal.Body className="space-y-3 px-4 py-3 text-sm" data-confirmation-reglement>
            {etat.etat === "confirmation" && etat.avertissement && (
              <p className="m-0 flex items-start gap-1.5 rounded-lg bg-[#fff6e0] px-3 py-2 text-[#7a5200]" role="alert" data-avertissement-reglement={etat.avertissement}>
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{t(`errors.${etat.avertissement}`)}
              </p>
            )}
            <dl className="m-0 grid grid-cols-2 gap-2.5">
              <Info libelle={t("start")} valeur={date(apercu.debut)} detail={`${apercu.premier ? t("startFirst") : t("startLast")} · ${heure(apercu.debut)}`} attribut="debut" />
              <Info libelle={t("end")} valeur={date(apercu.fin)} detail={`${t("endHint")} · ${heure(apercu.fin)}`} attribut="fin" />
              <Info libelle={apercu.premier ? t("daysCountFirst") : t("daysCount")} valeur={t("days", { n: apercu.jours, formatted: nombre(apercu.jours) })} attribut="jours" />
              <Info libelle={t("quantity")} valeur={nombre(apercu.quantite)} attribut="quantite" />
              <Info libelle={t("totalSales")} valeur={montant(apercu.totalVentes)} attribut="ventes" />
              <Info libelle={t("commission")} valeur={montant(apercu.commission)} attribut="commission" />
            </dl>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[#e8f1eb] px-3.5 py-3 text-[#17533a]" data-apercu="part">
              <span className="font-semibold">{t("part")}</span>
              <span className="text-xl font-bold tabular-nums" data-valeur>{montant(apercu.partBibliotheque)}</span>
            </div>
            {apercu.derniereLigne === null
              ? <p className="m-0 text-[#7a5200]" data-aucune-vente-reglement>{t("noSales")}</p>
              : <p className="m-0 text-xs text-page-muted">{t("note")}</p>}
          </Modal.Body>
        )}
        <Modal.Footer className="gap-2 px-4 py-3">
          <button type="button" className="btn btn-outline-secondary btn-sm" disabled={etat.etat === "reglement"}
            onClick={() => setEtat({ etat: "repos" })} data-annuler-reglement>{t("cancel")}</button>
          <button type="button" className="btn btn-primary btn-sm inline-flex items-center gap-2" data-confirmer-reglement
            disabled={etat.etat === "reglement" || !apercu || apercu.derniereLigne === null || apercu.partBibliotheque <= 0}
            onClick={() => { if (etat.etat === "confirmation") void confirmer(etat.apercu); }}>
            {etat.etat === "reglement" && <Spinner animation="border" size="sm" aria-hidden="true" />}
            {etat.etat === "reglement" ? t("settling") : t("confirm")}
          </button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}
