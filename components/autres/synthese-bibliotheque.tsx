"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { AlertTriangle, ChevronRight, HandCoins } from "lucide-react";
import { enregistrerReglementAutres } from "@/app/bibliotheques-autres/actions";
import type { ResultatReglement, StatistiquesBibliotheque } from "@/lib/livres/autres-types";

type Props = { bibliothequeId: number; nom: string; stats: StatistiquesBibliotheque };

/**
 * Synthèse d'une bibliothèque (maquette) : carte « Stock » (titres, déposé,
 * vendu, restant, taux de vente) et carte « Finances » (ventes, commission,
 * montant dû à la bibliothèque, paiement).
 */
export function SyntheseBibliotheque({ bibliothequeId, nom, stats }: Props) {
  const t = useTranslations("autres.detail");
  const ts = useTranslations("autres.stats");
  const format = useFormatter();
  const router = useRouter();
  const [paiement, setPaiement] = useState(0);
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", minimumFractionDigits: 0, maximumFractionDigits: 2, numberingSystem: "latn" });
  const taux = stats.quantiteDeposee > 0 ? Math.round((stats.quantiteVendue / stats.quantiteDeposee) * 1000) / 10 : 0;
  const reste = Math.max(0, Math.round((stats.montantBibliotheque - stats.totalRegle) * 100) / 100);

  const Case = ({ libelle, valeur, classe = "bg-[#f4f6f3]", texte = "text-page-fg", detail, ...rest }: { libelle: string; valeur: string; classe?: string; texte?: string; detail?: string; [d: `data-${string}`]: string | undefined }) => (
    <div className={`rounded-xl px-4 py-3.5 ${classe}`} {...rest}>
      <p className={`m-0 text-xs font-medium ${texte === "text-page-fg" ? "text-page-muted" : texte}`}>{libelle}</p>
      <p className={`m-0 mt-1.5 whitespace-nowrap text-lg font-bold tabular-nums sm:text-xl xl:text-2xl ${texte}`} data-stat-valeur>{valeur}</p>
      {detail && <p className={`m-0 mt-0.5 text-xs ${texte === "text-page-fg" ? "text-page-muted" : texte} opacity-80`}>{detail}</p>}
    </div>
  );

  return (
    <div className="grid gap-5 lg:grid-cols-2" data-stats="bibliotheque">
      {/* Stock */}
      <section className="card p-5" aria-labelledby="synthese-stock">
        <h2 id="synthese-stock" className="m-0 text-sm font-semibold text-page-muted">{t("stock")}</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Case libelle={ts("books")} valeur={nombre(stats.livresDifferents)} />
          <Case libelle={ts("deposited")} valeur={nombre(stats.quantiteDeposee)} />
          <Case libelle={ts("sold")} valeur={nombre(stats.quantiteVendue)} />
          <Case libelle={ts("remaining")} valeur={nombre(stats.quantiteRestante)} />
        </div>
        <div className="mt-4" data-taux-vente>
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="text-page-muted">{t("sellRate")}</span>
            <span className="font-bold text-page-fg tabular-nums" dir="ltr">{format.number(taux, { maximumFractionDigits: 1, numberingSystem: "latn" })}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#e6ebe6]" role="progressbar" aria-valuenow={taux} aria-valuemin={0} aria-valuemax={100} aria-label={t("sellRate")}>
            <div className="h-full rounded-full bg-[#1b5e3b]" style={{ width: `${Math.min(100, taux)}%`, minWidth: taux > 0 ? "0.5rem" : 0 }} />
          </div>
        </div>
      </section>

      {/* Finances */}
      <section className="card p-5" aria-labelledby="synthese-finances">
        <h2 id="synthese-finances" className="m-0 text-sm font-semibold text-page-muted">{t("finance")}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Case libelle={ts("revenue")} valeur={montant(stats.chiffreAffaires)} />
          <Case libelle={ts("commission")} valeur={montant(stats.commission)} classe="bg-[#e8f1eb]" texte="text-[#17533a]" />
          <Case libelle={t("owed")} valeur={montant(reste)} classe="bg-[#fbf1dc]" texte="text-[#7a5200]"
            detail={stats.totalRegle > 0 ? t("owedDetail", { paid: montant(stats.totalRegle), total: montant(stats.montantBibliotheque) }) : undefined} data-reste-a-payer={String(reste)} />
        </div>
        <button type="button" className="mt-4 inline-flex items-center gap-1 border-0 bg-transparent p-0 text-sm font-semibold text-[#17533a] hover:underline disabled:text-page-subtle disabled:no-underline"
          onClick={() => setPaiement(Date.now())} disabled={reste <= 0} data-enregistrer-paiement>
          {t("recordPayment")}<ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
        </button>
      </section>

      {paiement > 0 && (
        <PaiementModal key={paiement} nom={nom} reste={reste} montant={montant}
          enregistrer={(m) => enregistrerReglementAutres(bibliothequeId, m)}
          onHide={() => setPaiement(0)} onSuccess={() => { setPaiement(0); router.refresh(); }} />
      )}
    </div>
  );
}

function PaiementModal({ nom, reste, montant, enregistrer, onHide, onSuccess }: {
  nom: string; reste: number; montant: (n: number) => string;
  enregistrer: (m: string) => Promise<ResultatReglement>; onHide: () => void; onSuccess: () => void;
}) {
  const t = useTranslations("autres.detail");
  const [valeur, setValeur] = useState(String(reste));
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const confirmer = () => {
    setErreur(null);
    demarrer(async () => {
      const r: ResultatReglement = await enregistrer(valeur).catch(() => ({ statut: "erreur", erreur: "generic" }));
      if (r.statut === "succes") onSuccess();
      else setErreur(r.erreur === "amountTooHigh" ? t("paymentErrors.amountTooHigh", { rest: montant(r.reste ?? reste) }) : t(`paymentErrors.${r.erreur}`));
    });
  };
  return (
    <Modal show onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true} dialogClassName="sm:max-w-[26rem]" aria-labelledby="paiement-titre" data-modale-paiement>
      <Modal.Header closeButton={!enCours} closeLabel={t("cancel")} className="px-4 py-3">
        <Modal.Title id="paiement-titre" className="flex items-center gap-2.5 text-base">
          <span className="flex size-8 items-center justify-center rounded-lg bg-[#fbf1dc] text-[#7a5200]"><HandCoins className="size-4" aria-hidden="true" /></span>
          {t("paymentTitle")}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body className="space-y-3 px-4 py-4 text-sm">
        <p className="m-0 text-page-fg">{t.rich("paymentMessage", { name: nom, rest: montant(reste), b: (c) => <strong><bdi>{c}</bdi></strong> })}</p>
        <div>
          <label htmlFor="paiement-montant" className="form-label mb-1.5">{t("paymentAmount")}</label>
          <div className="relative" dir="ltr">
            <input id="paiement-montant" type="text" inputMode="decimal" className={`form-control h-11 pe-14 tabular-nums ${erreur ? "is-invalid bg-none!" : ""}`}
              value={valeur} onChange={(e) => { setValeur(e.target.value); setErreur(null); }} disabled={enCours} data-montant-paiement />
            <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-sm text-page-subtle">MRU</span>
          </div>
        </div>
        <p className="m-0 text-xs text-page-muted">{t("paymentNote")}</p>
        {erreur && <p className="m-0 flex items-center gap-1.5 rounded-md bg-red-50 px-3 py-2 text-[#a3302a]" role="alert" data-erreur-paiement><AlertTriangle className="size-4 shrink-0" aria-hidden="true" />{erreur}</p>}
      </Modal.Body>
      <Modal.Footer className="gap-2 px-4 py-3">
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onHide} disabled={enCours}>{t("cancel")}</button>
        <button type="button" className="btn btn-primary btn-sm inline-flex items-center gap-2" onClick={confirmer} disabled={enCours} data-confirmer-paiement>
          {enCours && <Spinner animation="border" size="sm" aria-hidden="true" />}{t("paymentConfirm")}
        </button>
      </Modal.Footer>
    </Modal>
  );
}
