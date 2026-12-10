"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { AlertTriangle, BookOpen, CalendarClock, CheckCircle2, FileText, HandCoins, History } from "lucide-react";
import { faireReglementAssocie } from "@/app/bibliotheques-associees/actions";
import { formaterMontant } from "@/lib/format/montant";
import { joursDepuis } from "@/lib/livres/reglements-types";
import {
  calculerReglement,
  pourcentageDar,
  dateHeureTransfert,
  lireQuantiteVendue,
  nomFichierDate,
  type BibliothequeAssociee,
  type CleErreurReglementAssocie,
  type LivreAssocie,
  type ReglementAssocie as Reglement,
} from "@/lib/livres/associees-types";
import { genererRapportVenteEntrepot } from "@/components/entrepot/rapport-vente";
import { IconeTaille } from "@/components/livres/livre-card";
import { ActionsPdf, telechargerPdf, useMiseEnFormePdf } from "./actions-pdf";

type Fiche = Pick<BibliothequeAssociee, "id" | "nom" | "telephone" | "commission">;

/**
 * PDF d'un règlement, dessiné à partir des valeurs FIGÉES du règlement (prix,
 * quantités, pourcentage, totaux, date) : il reste identique même si un prix ou
 * la commission de la bibliothèque change ensuite.
 */
function useProduirePdfReglement(bibliotheque: Fiche) {
  const pdf = useMiseEnFormePdf("associees.settlement.pdf");
  const format = useFormatter();
  const pourcent = (n: number) => `${format.number(n, { maximumFractionDigits: 2, numberingSystem: "latn" })}%`;
  return (r: Reglement) => {
    const date = dateHeureTransfert(r.date);
    return genererRapportVenteEntrepot({
      vente: {
        id: r.id,
        reference: date,
        date: r.date,
        nomClient: bibliotheque.nom,
        telephone: bibliotheque.telephone,
        lignes: r.lignes.map((l) => ({ livreId: l.livreAssocieId, nom: l.nom, type: l.type, quantite: l.quantite, prixUnitaire: l.prixUnitaire, total: l.total })),
        total: r.totalVentes,
      },
      rtl: pdf.rtl,
      montant: pdf.montant,
      nombre: pdf.nombre,
      dateVente: date,
      // Pied de page : date du règlement (et non de la génération) -> PDF identique à chaque ouverture
      dateGeneration: date,
      libelles: pdf.libelles,
      infosSupplementaires: [[pdf.t("commissionRate"), pourcent(r.commission)]],
      // Pourcentages et montants figés du règlement : part de la bibliothèque, puis le reste pour DAR AL-TAYSIR
      resume: {
        lignes: [
          [pdf.t("items"), pdf.nombre(r.quantite)],
          [pdf.t("totalSales"), pdf.montant(r.totalVentes)],
          [pdf.t("libraryPart", { pct: pourcent(r.commission) }), pdf.montant(r.partBibliotheque)],
        ],
        libelleTotal: pdf.t("darPart", { pct: pourcent(pourcentageDar(r.commission)) }),
        total: r.partDar,
      },
    });
  };
}

type Props = {
  bibliotheque: Fiche;
  /** Tous les livres de la bibliothèque (sans filtre) */
  livres: LivreAssocie[];
  /** Règlements enregistrés, du plus récent au plus ancien */
  reglements: Reglement[];
  /** Jours depuis le dernier règlement, calculés par le serveur (premier affichage) */
  joursServeur: number | null;
  /** Après un règlement enregistré (notification de l'espace) */
  onRegle: (r: Reglement) => void;
};

/**
 * En-tête « règlement » d'une bibliothèque associée : indicateur (calendrier) du
 * nombre de jours depuis le dernier règlement, « Historique (n) » (liste des
 * règlements avec leur PDF) et « Faire le règlement » (saisie des quantités
 * vendues, confirmation, PDF téléchargé). Aucune statistique cumulée.
 */
export function ReglementAssocie({ bibliotheque, livres, reglements, joursServeur, onRegle }: Props) {
  const t = useTranslations("associees.settlement");
  const format = useFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const dernier = reglements[0]?.date ?? null;
  const [jours, setJours] = useState(joursServeur);
  const [historique, setHistorique] = useState(false);
  const [saisie, setSaisie] = useState(0);

  // Compteur dynamique : recalculé depuis la date du dernier règlement (heure de Nouakchott)
  useEffect(() => {
    if (!dernier) { setJours(null); return; }
    const maj = () => setJours(joursDepuis(dernier));
    maj();
    const minuterie = setInterval(maj, 60_000);
    return () => clearInterval(minuterie);
  }, [dernier]);

  const bouton = "inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors";

  return (
    <div className="flex flex-wrap items-center gap-2.5" data-reglement-associe>
      {/* Indicateur : jours depuis le dernier règlement */}
      <div className="flex items-center gap-2.5 rounded-xl border border-card-border bg-white px-3 py-1.5" data-jours-reglement={jours ?? "aucun"}>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#fbf1dc] text-[#7a5200]">
          <CalendarClock className="size-4" aria-hidden="true" />
        </span>
        <span className="text-sm font-semibold text-page-fg" data-texte-jours>
          {jours === null ? t("none") : jours === 0 ? t("today") : t("sinceLast", { n: jours, formatted: nombre(jours) })}
        </span>
      </div>
      <button type="button" className={`${bouton} border border-card-border bg-white text-page-fg hover:bg-[#f2f5f2]`} onClick={() => setHistorique(true)}
        aria-label={t("historyLabel", { formatted: nombre(reglements.length) })} data-historique-reglements={reglements.length}>
        <History className="size-4" aria-hidden="true" />{t("history", { formatted: nombre(reglements.length) })}
      </button>
      <button type="button" className={`${bouton} btn btn-primary`} onClick={() => setSaisie(Date.now())} data-faire-reglement>
        <HandCoins className="size-5" aria-hidden="true" />{t("button")}
      </button>

      {historique && <HistoriqueModal bibliotheque={bibliotheque} reglements={reglements} onHide={() => setHistorique(false)} />}
      {saisie > 0 && <SaisieModal key={saisie} bibliotheque={bibliotheque} livres={livres} onHide={() => setSaisie(0)} onRegle={onRegle} />}
    </div>
  );
}

/* Historique : un PDF par règlement (date, livres et exemplaires vendus), ouvrir / télécharger / imprimer. */
function HistoriqueModal({ bibliotheque, reglements, onHide }: { bibliotheque: Fiche; reglements: Reglement[]; onHide: () => void }) {
  const t = useTranslations("associees.settlement");
  const format = useFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const produire = useProduirePdfReglement(bibliotheque);
  const id = useId();
  return (
    <Modal show onHide={onHide} centered size="lg" scrollable aria-labelledby={`${id}-titre`} data-modale-historique-reglements>
      <Modal.Header closeButton closeLabel={t("close")} className="px-4 py-3">
        <Modal.Title id={`${id}-titre`} className="flex items-center gap-2.5 text-base font-semibold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-[#e8f1eb] text-[#17533a]"><History className="size-4" aria-hidden="true" /></span>
          {t("historyTitle")}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body className="space-y-3 px-4 py-3">
        {reglements.length === 0 ? (
          <p className="m-0 py-6 text-center text-sm text-page-muted" data-reglements-vide>{t("historyEmpty")}</p>
        ) : (
          <>
            <p className="m-0 text-xs text-page-muted">{t("historyHint")}</p>
            <ul className="m-0 list-none space-y-2.5 p-0" data-liste-reglements>
              {reglements.map((r) => {
                const date = dateHeureTransfert(r.date);
                return (
                  <li key={r.id} data-reglement={r.id}
                    className="flex flex-col gap-3 rounded-xl border border-card-border bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="relative flex size-11 shrink-0 items-center justify-center rounded-lg border border-card-border bg-[#fdf3f2]" aria-hidden="true">
                        <FileText className="size-5 text-[#b23b31]/40" />
                        <span className="absolute bottom-1 rounded bg-[#b23b31] px-1 text-[0.6rem] font-bold leading-4 text-white">PDF</span>
                      </span>
                      <div className="min-w-0">
                        <p className="m-0 text-[0.95rem] font-bold text-page-fg"><bdi dir="ltr" className="tabular-nums" data-date-reglement>{date}</bdi></p>
                        <p className="m-0 text-xs text-page-muted">
                          {t("itemDetail", { books: r.lignes.length, booksFormatted: nombre(r.lignes.length), copies: r.quantite, copiesFormatted: nombre(r.quantite) })}
                        </p>
                      </div>
                    </div>
                    <ActionsPdf produire={() => produire(r)} nomFichier={nomFichierDate(r.date)} type="reglement" id={r.id}
                      libelleOuvrir={t("openLabel", { date })} libelleTelecharger={t("downloadLabel", { date })} />
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Modal.Body>
    </Modal>
  );
}

type Etat =
  | { etat: "saisie"; erreur?: CleErreurReglementAssocie; livreId?: number; stockActuel?: number }
  | { etat: "envoi" }
  | { etat: "succes"; reglement: Reglement; url: string | null };

/* « Faire le règlement » : tous les livres, quantité vendue vide par défaut, totaux en direct. */
function SaisieModal({ bibliotheque, livres, onHide, onRegle }: { bibliotheque: Fiche; livres: LivreAssocie[]; onHide: () => void; onRegle: (r: Reglement) => void }) {
  const t = useTranslations("associees.settlement");
  const tTypes = useTranslations("common.bookTypes");
  const format = useFormatter();
  const locale = useLocale();
  const router = useRouter();
  const id = useId();
  const produire = useProduirePdfReglement(bibliotheque);
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);
  const pourcentTexte = (n: number) => `${format.number(n, { maximumFractionDigits: 2, numberingSystem: "latn" })}%`;
  const pourcent = pourcentTexte(bibliotheque.commission);
  const pourcentDar = pourcentTexte(pourcentageDar(bibliotheque.commission));
  const [quantites, setQuantites] = useState<Record<number, string>>({});
  const [etat, setEtat] = useState<Etat>({ etat: "saisie" });

  // Contrôle de chaque ligne : vide = 0 ; entier >= 0 ; pas plus que le stock
  const lignes = livres.map((l) => {
    const texte = quantites[l.id] ?? "";
    const q = lireQuantiteVendue(texte);
    const erreur = !Number.isSafeInteger(q) ? t("errors.quantityInvalid") : q > l.stock ? t("errors.stockInsufficient", { stock: nombre(l.stock) }) : null;
    return { livre: l, texte, quantite: Number.isSafeInteger(q) ? q : 0, erreur };
  });
  const vendues = lignes.filter((l) => !l.erreur && l.quantite > 0);
  const calcul = calculerReglement(vendues.map((l) => ({ quantite: l.quantite, prix: l.livre.prixVente })), bibliotheque.commission);
  const invalide = lignes.some((l) => l.erreur);
  const envoi = etat.etat === "envoi";

  const confirmer = async () => {
    if (envoi || invalide || vendues.length === 0) return;
    setEtat({ etat: "envoi" });
    const r = await faireReglementAssocie(bibliotheque.id, vendues.map((l) => ({ livreId: l.livre.id, quantite: String(l.quantite), prix: l.livre.prixVente })), bibliotheque.commission)
      .catch(() => null);
    if (!r) { setEtat({ etat: "saisie", erreur: "generic" }); return; }
    if (r.statut === "erreur") { setEtat({ etat: "saisie", erreur: r.erreur, livreId: r.livreId, stockActuel: r.stockActuel }); return; }
    // Règlement enregistré : PDF produit et téléchargé automatiquement (nom = date du règlement)
    let url: string | null = null;
    try {
      url = URL.createObjectURL(await produire(r.reglement));
      telechargerPdf(url, nomFichierDate(r.reglement.date));
    } catch (e) {
      console.error("PDF du règlement :", e);
    }
    setEtat({ etat: "succes", reglement: r.reglement, url });
    onRegle(r.reglement);
    router.refresh();
  };

  const erreurServeur = etat.etat === "saisie" && etat.erreur
    ? etat.erreur === "stockInsufficient" ? t("errors.stockInsufficientServer") : t(`errors.${etat.erreur}`)
    : null;

  return (
    <Modal show onHide={envoi ? undefined : onHide} centered size="lg" scrollable backdrop={envoi ? "static" : true} keyboard={!envoi}
      aria-labelledby={`${id}-titre`} data-modale-reglement>
      <Modal.Header closeButton={!envoi} closeLabel={t("close")} className="px-4 py-3">
        <Modal.Title id={`${id}-titre`} className="flex min-w-0 items-center gap-2.5 text-base font-semibold">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#e8f1eb] text-[#17533a]"><HandCoins className="size-4" aria-hidden="true" /></span>
          <span className="min-w-0">
            <span className="block">{t("title")}</span>
            <span className="block truncate text-xs font-normal text-page-muted"><bdi>{bibliotheque.nom}</bdi> · <span data-commission-reglement={bibliotheque.commission}>{t("commissionApplied", { pct: pourcent })}</span></span>
          </span>
        </Modal.Title>
      </Modal.Header>

      {etat.etat === "succes" ? (
        <Modal.Body className="space-y-4 px-4 py-4" data-succes-reglement={etat.reglement.id}>
          <div className="flex items-start gap-3 rounded-xl bg-[#eef6f1] p-3.5">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-[#17533a]" aria-hidden="true" />
            <div className="min-w-0 text-sm">
              <p className="m-0 font-semibold text-page-fg">{t("successTitle", { date: dateHeureTransfert(etat.reglement.date) })}</p>
              <p className="m-0 mt-0.5 text-page-muted">{etat.url ? t("successDetail") : t("successPdfError")}</p>
            </div>
          </div>
          <dl className="m-0 space-y-1.5 text-sm" data-resume-enregistre>
            <div className="flex justify-between gap-3"><dt className="text-page-muted">{t("totalSales")}</dt><dd className="m-0 font-semibold tabular-nums" data-total-ventes={etat.reglement.totalVentes}>{montant(etat.reglement.totalVentes)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-page-muted">{t("libraryPart", { pct: pourcentTexte(etat.reglement.commission) })}</dt><dd className="m-0 font-semibold tabular-nums" data-montant-bibliotheque={etat.reglement.partBibliotheque}>{montant(etat.reglement.partBibliotheque)}</dd></div>
            <div className="flex justify-between gap-3 rounded-lg bg-[#e8f1eb] px-3 py-2 text-[#17533a]"><dt className="font-semibold">{t("darPart", { pct: pourcentTexte(pourcentageDar(etat.reglement.commission)) })}</dt><dd className="m-0 text-lg font-bold tabular-nums" data-part-dar={etat.reglement.partDar}>{montant(etat.reglement.partDar)}</dd></div>
          </dl>
          <ActionsPdf produire={() => produire(etat.reglement)} urlInitiale={etat.url ?? undefined} nomFichier={nomFichierDate(etat.reglement.date)} type="reglement" id={etat.reglement.id}
            libelleOuvrir={t("openLabel", { date: dateHeureTransfert(etat.reglement.date) })} libelleTelecharger={t("downloadLabel", { date: dateHeureTransfert(etat.reglement.date) })} />
        </Modal.Body>
      ) : (
        <Modal.Body className="space-y-3 px-4 py-3">
          <p className="m-0 text-sm text-page-muted">{t("intro")}</p>
          {livres.length === 0 ? (
            <p className="m-0 py-6 text-center text-sm text-page-muted" data-reglement-sans-livre>{t("noBooks")}</p>
          ) : (
            <ul className="m-0 list-none divide-y divide-card-border overflow-hidden rounded-xl border border-card-border p-0" data-lignes-reglement>
              {lignes.map(({ livre: l, texte, quantite, erreur }) => {
                const erreurLigne = erreur ?? (etat.etat === "saisie" && etat.livreId === l.id && etat.erreur === "stockInsufficient" && etat.stockActuel !== undefined
                  ? t("errors.stockInsufficient", { stock: nombre(etat.stockActuel) }) : null);
                return (
                  <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 sm:flex-nowrap" data-ligne-reglement={l.id}>
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="flex aspect-[3/4] w-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-[#eef2ee]">
                        {l.imageUrl ? <img src={l.imageUrl} alt="" className="size-full object-cover" loading="lazy" /> : <BookOpen className="size-4 text-page-subtle" aria-hidden="true" />}
                      </div>
                      <div className="min-w-0">
                        <p className="m-0 line-clamp-2 text-sm font-semibold text-page-fg" data-titre-reglement>{l.nom}</p>
                        <p className="m-0 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-page-muted">
                          <span className="inline-flex items-center gap-1.5" title={tTypes(l.type)}><IconeTaille type={l.type} /><span>{tTypes(l.type)}</span></span>
                          <span className="whitespace-nowrap font-semibold tabular-nums text-[#17533a]" data-prix-reglement={l.prixVente}>{montant(l.prixVente)}</span>
                          <span className={`whitespace-nowrap tabular-nums ${l.stock === 0 ? "text-[#a3302a]" : ""}`} data-disponible-reglement={l.stock}>
                            {l.stock === 0 ? t("outOfStock") : `${t("available")} : ${nombre(l.stock)}`}
                          </span>
                        </p>
                      </div>
                    </div>
                    <div className="flex w-full flex-col items-end gap-1 sm:w-36 sm:shrink-0">
                      <input value={texte} inputMode="numeric" dir="ltr" disabled={envoi || l.stock === 0}
                        onChange={(e) => { setQuantites((q) => ({ ...q, [l.id]: e.target.value })); if (etat.etat === "saisie" && etat.erreur) setEtat({ etat: "saisie" }); }}
                        aria-label={t("soldLabel", { name: l.nom, stock: nombre(l.stock) })} aria-invalid={!!erreurLigne}
                        className={`form-control h-10 w-full text-end tabular-nums sm:w-36 ${erreurLigne ? "is-invalid" : ""}`} data-quantite-vendue={l.id} />
                      {erreurLigne ? (
                        <span className="text-end text-xs text-[#a3302a]" role="alert" data-erreur-ligne-reglement={l.id}>{erreurLigne}</span>
                      ) : quantite > 0 ? (
                        <span className="text-xs font-semibold tabular-nums text-page-fg" data-total-ligne-reglement={l.id}>{t("lineTotal", { amount: montant(l.prixVente * quantite) })}</span>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Modal.Body>
      )}

      {etat.etat !== "succes" && (
        <div className="space-y-2 border-t border-card-border bg-[#f7faf8] px-4 py-3" data-resume-reglement>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
            <span className="text-page-muted" data-exemplaires-vendus={calcul.quantite}>{t("copiesSold", { n: calcul.quantite, formatted: nombre(calcul.quantite) })}</span>
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              <span>{t("totalSales")} : <b className="tabular-nums" data-total-ventes={calcul.total}>{montant(calcul.total)}</b></span>
              <span>{t("libraryPart", { pct: pourcent })} : <b className="tabular-nums" data-montant-bibliotheque={calcul.partBibliotheque}>{montant(calcul.partBibliotheque)}</b></span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-lg bg-[#e8f1eb] px-3 py-2 text-[#17533a]">
            <span className="text-sm font-semibold">{t("darPart", { pct: pourcentDar })}</span>
            <span className="text-lg font-bold tabular-nums" data-part-dar={calcul.partDar}>{montant(calcul.partDar)}</span>
          </div>
          {erreurServeur && (
            <p className="m-0 flex items-start gap-1.5 text-sm text-[#a3302a]" role="alert" data-erreur-reglement={etat.etat === "saisie" ? etat.erreur : undefined}>
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{erreurServeur}
            </p>
          )}
        </div>
      )}

      <Modal.Footer className="gap-2 px-4 py-3">
        {etat.etat === "succes" ? (
          <button type="button" className="btn btn-primary" onClick={onHide} data-fermer-reglement>{t("close")}</button>
        ) : (
          <>
            <button type="button" className="btn btn-outline-secondary" onClick={onHide} disabled={envoi} data-annuler-reglement>{t("cancel")}</button>
            <button type="button" className="btn btn-primary inline-flex items-center gap-2" onClick={confirmer} disabled={envoi || invalide || vendues.length === 0} data-confirmer-reglement>
              {envoi && <Spinner animation="border" size="sm" aria-hidden="true" />}{envoi ? t("settling") : t("confirm")}
            </button>
          </>
        )}
      </Modal.Footer>
    </Modal>
  );
}
