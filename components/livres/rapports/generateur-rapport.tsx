"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { AlertTriangle, CheckCircle2, Download, ExternalLink, FileChartColumn, RefreshCw } from "lucide-react";
import { BRAND_FULL_NAME_AR, BRAND_NAME } from "@/i18n/brand";
import {
  FUSEAU,
  RAPPORT_TAILLE_MAX,
  nomFichierRapport,
  periodeDuMois,
  verifierPeriode,
  type CleErreurEnregistrement,
  type Rapport,
  type ResultatEnregistrement,
  type ResultatEnvoi,
  type ResultatPreparation,
} from "@/lib/livres/rapports-types";
import { genererPdfRapport } from "./pdf-rapport";
import { urlRapport, urlTelechargementRapport } from "./urls";

type Props = {
  preparer: (debut: string, fin: string) => Promise<ResultatPreparation>;
  preparerEnvoi: (debut: string, fin: string, remplacer: boolean) => Promise<ResultatEnvoi>;
  enregistrer: (debut: string, fin: string, remplacer: boolean) => Promise<ResultatEnregistrement>;
};

type Etat =
  | { etat: "repos" }
  | { etat: "calcul" }
  | { etat: "confirmation"; rapport: Rapport }
  | { etat: "generation" }
  | { etat: "envoi" }
  | { etat: "succes"; id: number; nom: string }
  | { etat: "erreur"; cle: CleErreurEnregistrement | "pdfGeneration" };

/** Aujourd'hui (AAAA-MM-JJ) à l'heure de Nouakchott. */
const aujourdhui = () => new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/**
 * Choix de la période (un mois, ou une date de début et une date de fin), puis
 * « Générer le rapport PDF » : chiffres lus sur le serveur, PDF dessiné ici,
 * puis enregistré dans la section Rapports. Une période déjà générée n'est
 * remplacée qu'après confirmation.
 */
export function GenerateurRapport({ preparer, preparerEnvoi, enregistrer }: Props) {
  const t = useTranslations("reports");
  const format = useFormatter();
  const locale = useLocale();
  const router = useRouter();
  const id = useId();
  const jour = aujourdhui();
  const [anneeCourante, moisCourant] = [Number(jour.slice(0, 4)), Number(jour.slice(5, 7))];

  const [mode, setMode] = useState<"mois" | "periode">("mois");
  const [annee, setAnnee] = useState(anneeCourante);
  const [mois, setMois] = useState(moisCourant);
  const [debutLibre, setDebutLibre] = useState(`${jour.slice(0, 8)}01`);
  const [finLibre, setFinLibre] = useState(jour);
  const [etat, setEtat] = useState<Etat>({ etat: "repos" });

  const periode = mode === "mois" ? periodeDuMois(annee, mois) : { debut: debutLibre, fin: finLibre };
  const erreurPeriode = verifierPeriode(periode.debut, periode.fin);
  const occupe = ["calcul", "generation", "envoi"].includes(etat.etat);

  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", minimumFractionDigits: 0, maximumFractionDigits: 2, numberingSystem: "latn" });
  const dateCourte = (j: string) => format.dateTime(new Date(`${j}T00:00:00Z`), { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC", numberingSystem: "latn" });
  const nomMois = (m: number) => format.dateTime(new Date(Date.UTC(2026, m - 1, 1)), { month: "long", timeZone: "UTC" });
  const annees = Array.from({ length: 6 }, (_, i) => anneeCourante - i);

  const produire = async (rapport: Rapport, remplacer: boolean) => {
    let pdf: Blob;
    try {
      setEtat({ etat: "generation" });
      pdf = await genererPdfRapport({
        rapport,
        rtl: locale === "ar",
        montant,
        nombre,
        libelles: {
          marque: locale === "ar" ? BRAND_FULL_NAME_AR : BRAND_NAME,
          marqueSecondaire: locale === "ar" ? null : BRAND_FULL_NAME_AR,
          titre: t("pdf.title"),
          periode: t("pdf.period", { start: dateCourte(rapport.debut), end: dateCourte(rapport.fin) }),
          generation: t("pdf.generatedOn", { date: format.dateTime(new Date(), { dateStyle: "long", timeStyle: "short", timeZone: FUSEAU, numberingSystem: "latn" }) }),
          resume: t("pdf.summary"),
          chiffreAffaires: t("pdf.revenue"),
          quantite: t("pdf.quantity"),
          livresDifferents: t("pdf.distinctBooks"),
          detail: t("pdf.detail"),
          numero: t("pdf.number"),
          livre: t("pdf.book"),
          quantiteTotale: t("pdf.totalQuantity"),
          prixMoyenColonne: t("pdf.averagePriceColumn"),
          chiffreAffairesColonne: t("pdf.revenueColumn"),
          aucuneVente: t("pdf.noSales"),
          pied: `${BRAND_NAME} · ${nomFichierRapport(rapport.debut, rapport.fin).slice(0, -4)}`,
          page: (n, total) => t("pdf.page", { n: nombre(n), total: nombre(total) }),
        },
      });
    } catch (e) {
      console.error("PDF rapport :", e);
      setEtat({ etat: "erreur", cle: "pdfGeneration" });
      return;
    }
    setEtat({ etat: "envoi" });
    const nom = nomFichierRapport(rapport.debut, rapport.fin);
    if (pdf.size > RAPPORT_TAILLE_MAX) { setEtat({ etat: "erreur", cle: "pdfTooLarge" }); return; }
    // 1) adresse signée (ce fichier seulement) ; 2) envoi direct au bucket privé ; 3) vérification et enregistrement
    const envoi: ResultatEnvoi = await preparerEnvoi(rapport.debut, rapport.fin, remplacer).catch(() => ({ statut: "erreur", erreur: "generic" }));
    if (envoi.statut === "erreur") {
      // Créé entre-temps (autre onglet) : on redemande la confirmation
      if (envoi.erreur === "exists" && !remplacer) { setEtat({ etat: "confirmation", rapport }); return; }
      setEtat({ etat: "erreur", cle: envoi.erreur });
      return;
    }
    const televerse = await fetch(envoi.url, { method: "PUT", headers: { "content-type": "application/pdf", "x-upsert": "true" }, body: pdf }).catch(() => null);
    if (!televerse?.ok) { setEtat({ etat: "erreur", cle: televerse?.status === 413 ? "pdfTooLarge" : "generic" }); return; }
    const r: ResultatEnregistrement = await enregistrer(rapport.debut, rapport.fin, remplacer).catch(() => ({ statut: "erreur", erreur: "generic" }));
    if (r.statut === "erreur") {
      if (r.erreur === "exists" && !remplacer) { setEtat({ etat: "confirmation", rapport }); return; }
      setEtat({ etat: "erreur", cle: r.erreur });
      return;
    }
    setEtat({ etat: "succes", id: r.id, nom });
    router.refresh();
  };

  const generer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (occupe || erreurPeriode) return;
    setEtat({ etat: "calcul" });
    const r: ResultatPreparation = await preparer(periode.debut, periode.fin).catch(() => ({ statut: "erreur", erreur: "generic" }));
    if (r.statut === "erreur") { setEtat({ etat: "erreur", cle: r.erreur }); return; }
    if (r.existe) { setEtat({ etat: "confirmation", rapport: r.rapport }); return; }
    await produire(r.rapport, false);
  };

  const libelleBouton = { calcul: t("computing"), generation: t("generating"), envoi: t("saving") }[etat.etat as "calcul"] ?? t("generate");

  return (
    <section className="card overflow-hidden" aria-labelledby={`${id}-titre`} data-generateur-rapport>
      <form className="grid lg:grid-cols-[minmax(0,1fr)_22rem]" onSubmit={generer} noValidate>
        {/* Choix de la période */}
        <div className="space-y-5 p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 id={`${id}-titre`} className="m-0 text-xl font-bold text-page-fg">{t("newReport")}</h2>
              <p className="m-0 mt-1 text-sm text-page-muted">{t("newReportHint")}</p>
            </div>
            <div className="inline-flex shrink-0 self-start rounded-xl bg-[#eef1ee] p-1" role="radiogroup" aria-label={t("periodType")}>
              {(["mois", "periode"] as const).map((m) => (
                <button key={m} type="button" role="radio" aria-checked={mode === m} disabled={occupe}
                  onClick={() => { setMode(m); setEtat({ etat: "repos" }); }}
                  className={`rounded-lg px-4 py-2 text-sm transition-colors ${mode === m ? "bg-white font-semibold text-[#17533a] shadow-sm" : "font-medium text-page-muted hover:text-page-fg"}`}
                  data-mode={m}>
                  {m === "mois" ? t("byMonth") : t("customPeriod")}
                </button>
              ))}
            </div>
          </div>

          {mode === "mois" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={`${id}-mois`} className="form-label mb-1.5">{t("month")}</label>
                <select id={`${id}-mois`} className="form-select h-12" value={mois} disabled={occupe}
                  onChange={(e) => { setMois(Number(e.target.value)); setEtat({ etat: "repos" }); }} data-mois>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{nomMois(m)}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor={`${id}-annee`} className="form-label mb-1.5">{t("year")}</label>
                <select id={`${id}-annee`} className="form-select h-12" value={annee} disabled={occupe}
                  onChange={(e) => { setAnnee(Number(e.target.value)); setEtat({ etat: "repos" }); }} data-annee>
                  {annees.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={`${id}-debut`} className="form-label mb-1.5">{t("startDate")}</label>
                <input id={`${id}-debut`} type="date" dir="ltr" className={`form-control h-12 ${erreurPeriode ? "is-invalid" : ""}`} value={debutLibre} disabled={occupe}
                  onChange={(e) => { setDebutLibre(e.target.value); setEtat({ etat: "repos" }); }} aria-invalid={!!erreurPeriode || undefined}
                  aria-describedby={erreurPeriode ? `${id}-erreur-periode` : undefined} data-debut />
              </div>
              <div>
                <label htmlFor={`${id}-fin`} className="form-label mb-1.5">{t("endDate")}</label>
                <input id={`${id}-fin`} type="date" dir="ltr" className={`form-control h-12 ${erreurPeriode ? "is-invalid" : ""}`} value={finLibre} disabled={occupe}
                  onChange={(e) => { setFinLibre(e.target.value); setEtat({ etat: "repos" }); }} aria-invalid={!!erreurPeriode || undefined}
                  aria-describedby={erreurPeriode ? `${id}-erreur-periode` : undefined} data-fin />
              </div>
            </div>
          )}
          {erreurPeriode && <p id={`${id}-erreur-periode`} className="m-0 text-sm text-[#a3302a]" role="alert" data-erreur-periode>{t(`errors.${erreurPeriode}`)}</p>}
        </div>

        {/* Résumé du rapport et génération */}
        <div className="flex flex-col gap-4 border-t border-card-border bg-[#fafbfa] p-5 sm:p-6 lg:border-s lg:border-t-0">
          <p className="m-0 text-sm font-semibold text-page-muted">{t("summaryTitle")}</p>
          <div className="flex items-center gap-3">
            <span className="relative flex size-14 shrink-0 items-center justify-center rounded-xl border border-card-border bg-white">
              <span className="absolute bottom-2 rounded bg-[#b23b31] px-1 text-[0.65rem] font-bold text-white">PDF</span>
            </span>
            {erreurPeriode ? (
              <p className="m-0 text-sm text-page-muted">—</p>
            ) : (
              <div className="min-w-0" data-resume-periode>
                <span dir="ltr" className="block truncate text-[0.95rem] font-bold text-page-fg" data-nom-prevu>{nomFichierRapport(periode.debut, periode.fin)}</span>
                <span className="mt-0.5 block text-sm text-page-muted">{t("periodPreview", { start: dateCourte(periode.debut), end: dateCourte(periode.fin) })}</span>
              </div>
            )}
          </div>
          <button type="submit" className="btn btn-primary inline-flex h-12 w-full items-center justify-center gap-2 text-base" disabled={occupe || !!erreurPeriode} data-generer>
            {occupe ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <FileChartColumn className="size-5" aria-hidden="true" />}
            {libelleBouton}
          </button>
          <div className="text-sm" role="status" aria-live="polite">
            {etat.etat === "succes" && (
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#17533a]" data-succes-rapport>
                <span className="inline-flex items-center gap-1.5 font-medium"><CheckCircle2 className="size-4" aria-hidden="true" />{t.rich("saved", { name: etat.nom, b: (c) => <bdi dir="ltr" className="font-semibold">{c}</bdi> })}</span>
                <a href={urlRapport(etat.id)} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-[#17533a] underline-offset-2 hover:underline">
                  <ExternalLink className="size-3.5" aria-hidden="true" />{t("openNow")}
                </a>
                <a href={urlTelechargementRapport(etat.id)} className="inline-flex items-center gap-1 text-[#17533a] underline-offset-2 hover:underline">
                  <Download className="size-3.5" aria-hidden="true" />{t("downloadNow")}
                </a>
              </span>
            )}
            {etat.etat === "erreur" && (
              <span className="inline-flex items-center gap-1.5 text-[#a3302a]" data-erreur-rapport>
                <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />{t(`errors.${etat.cle}`)}
              </span>
            )}
          </div>
        </div>
      </form>

      <Modal show={etat.etat === "confirmation"} onHide={() => setEtat({ etat: "repos" })} centered dialogClassName="sm:max-w-[26rem]"
        aria-labelledby={`${id}-confirmation-titre`}>
        <Modal.Header closeButton closeLabel={t("cancel")} className="px-4 py-3">
          <Modal.Title id={`${id}-confirmation-titre`} className="flex items-center gap-2.5 text-base font-semibold">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#fff6e0] text-[#8a6100]">
              <RefreshCw className="size-4" aria-hidden="true" />
            </span>
            {t("replaceTitle")}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="space-y-2 px-4 py-3 text-sm" data-confirmation-remplacement>
          {etat.etat === "confirmation" && (
            <p className="m-0 text-page-fg">{t.rich("replaceMessage", { name: nomFichierRapport(etat.rapport.debut, etat.rapport.fin), b: (c) => <strong><bdi dir="ltr">{c}</bdi></strong> })}</p>
          )}
          <p className="m-0 text-page-muted">{t("replaceNote")}</p>
        </Modal.Body>
        <Modal.Footer className="gap-2 px-4 py-3">
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setEtat({ etat: "repos" })}>{t("cancel")}</button>
          <button type="button" className="btn btn-primary btn-sm" data-confirmer-remplacement
            onClick={() => { if (etat.etat === "confirmation") void produire(etat.rapport, true); }}>
            {t("replaceConfirm")}
          </button>
        </Modal.Footer>
      </Modal>
    </section>
  );
}
