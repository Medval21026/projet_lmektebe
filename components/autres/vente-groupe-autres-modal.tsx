"use client";

import { useMemo, useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { AlertTriangle, CheckCircle2, ShoppingBag, X } from "lucide-react";
import { SelecteurLivres } from "@/components/livres/vente-groupe/selecteur-livres";
import { lirePrix, lireQuantite } from "@/lib/livres/vente-groupe-types";
import {
  partagerMontant,
  type CleErreurVenteGroupeAutres,
  type LigneVenteGroupeAutres,
  type ResultatVenteGroupeAutres,
} from "@/lib/livres/autres-types";
import type { Livre } from "@/lib/livres/types";

type Ligne = { livre: Livre; quantite: string; prix: string };
type Succes = Extract<ResultatVenteGroupeAutres, { statut: "succes" }>;

type Props = {
  livres: Livre[];
  /** Taux ACTUEL de la bibliothèque (%) : figé par la base sur chaque ligne vendue */
  commission: number;
  vendre: (lignes: LigneVenteGroupeAutres[]) => Promise<ResultatVenteGroupeAutres>;
  onHide: () => void;
};

const centimes = (n: number) => Math.round(n * 100);

/**
 * Vente par groupe dans UNE bibliothèque des autres : plusieurs de ses livres,
 * quantités et prix, total recalculé en direct avec la commission de
 * DAR AL-TAYSIR et la part de la bibliothèque, puis une seule vente.
 */
export function VenteGroupeAutresModal({ livres, commission, vendre, onHide }: Props) {
  const t = useTranslations("autres.groupSale");
  const tg = useTranslations("groupSale");
  const format = useFormatter();
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [erreurs, setErreurs] = useState<{ general?: CleErreurVenteGroupeAutres; lignes: Map<number, string> }>({ lignes: new Map() });
  const [succes, setSucces] = useState<Succes | null>(null);
  const [enCours, demarrer] = useTransition();

  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", minimumFractionDigits: 0, maximumFractionDigits: 2, numberingSystem: "latn" });
  const taux = (n: number) => `${format.number(n, { maximumFractionDigits: 2, numberingSystem: "latn" })} %`;

  const vendables = useMemo(() => livres.map((l) => ({ id: l.id, nom: l.nom, prixVente: l.prixVente, stock: l.stock })), [livres]);
  const exclus = useMemo(() => new Set(lignes.map((l) => l.livre.id)), [lignes]);
  const totalLigne = (l: Ligne) => { const q = lireQuantite(l.quantite), p = lirePrix(l.prix); return Number.isFinite(q) && Number.isFinite(p) ? (q * centimes(p)) / 100 : null; };
  const total = lignes.reduce((s, l) => s + centimes(totalLigne(l) ?? 0), 0) / 100;
  const partage = partagerMontant(total, commission);

  const modifier = (id: number, champ: "quantite" | "prix", valeur: string) => {
    setLignes((ls) => ls.map((l) => (l.livre.id === id ? { ...l, [champ]: valeur } : l)));
    setErreurs((e) => { const m = new Map(e.lignes); m.delete(id); return { lignes: m }; });
  };

  const verifier = () => {
    const m = new Map<number, string>();
    for (const l of lignes) {
      const q = lireQuantite(l.quantite);
      if (!Number.isFinite(q)) m.set(l.livre.id, t("errors.quantityInvalid"));
      else if (q > l.livre.stock) m.set(l.livre.id, t("errors.stockInsufficient", { n: nombre(l.livre.stock) }));
      else if (!Number.isFinite(lirePrix(l.prix))) m.set(l.livre.id, t("errors.priceInvalid"));
    }
    const general = lignes.length === 0 ? "noBooks" as const : undefined;
    setErreurs({ general, lignes: m });
    return !general && m.size === 0;
  };

  const confirmer = () => {
    if (enCours || !verifier()) return;
    demarrer(async () => {
      const r: ResultatVenteGroupeAutres = await vendre(lignes.map((l) => ({ livreId: l.livre.id, quantite: l.quantite.trim(), prix: l.prix.trim() })))
        .catch(() => ({ statut: "erreur", erreur: "generic" }));
      if (r.statut === "succes") { setSucces(r); return; }
      if (r.livreId !== undefined && lignes.some((l) => l.livre.id === r.livreId)) {
        const msg = r.erreur === "stockInsufficient" ? t("errors.stockInsufficient", { n: nombre(r.stockActuel ?? 0) }) : t(`errors.${r.erreur}`);
        setErreurs({ lignes: new Map([[r.livreId, msg]]) });
      } else setErreurs({ general: r.erreur, lignes: new Map() });
    });
  };

  return (
    <Modal show onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true} size="lg" scrollable fullscreen="sm-down"
      aria-labelledby="vente-groupe-autres-titre" data-modale-vente-groupe-autres>
      <Modal.Header closeButton={!enCours} closeLabel={t("cancel")} className="px-4 py-3">
        <Modal.Title id="vente-groupe-autres-titre" className="flex items-center gap-2.5 text-base font-semibold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-[#e8f1eb] text-[#17533a]"><ShoppingBag className="size-4" aria-hidden="true" /></span>
          {t("title")}
        </Modal.Title>
      </Modal.Header>

      {succes ? (
        <>
          <Modal.Body className="px-4 py-4" data-vente-groupe-autres-enregistree>
            <div className="flex items-start gap-3 rounded-lg border border-[#d3e5da] bg-[#eef6f1] px-3 py-3" role="status">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-[#1b5e3b]" aria-hidden="true" />
              <div className="min-w-0 space-y-1 text-sm">
                <p className="m-0 font-semibold text-page-fg">{t("success", { n: succes.livres, formatted: nombre(succes.livres), copies: nombre(succes.exemplaires) })}</p>
                <p className="m-0 text-base font-bold text-[#17533a]">{t("successTotal", { total: montant(succes.total) })}</p>
                <p className="m-0 text-page-muted">{t("successSplit", { rate: taux(succes.taux), commission: montant(succes.commission), library: montant(succes.bibliotheque) })}</p>
              </div>
            </div>
          </Modal.Body>
          <Modal.Footer className="px-4 py-2.5">
            <button type="button" className="btn btn-primary btn-sm" onClick={onHide} data-fermer>{t("close")}</button>
          </Modal.Footer>
        </>
      ) : (
        <>
          <Modal.Body className="space-y-4 px-4 py-4">
            <p className="m-0 text-sm text-page-muted" data-taux>{t("hint", { rate: taux(commission) })}</p>
            <SelecteurLivres livres={vendables} exclus={exclus} invalide={erreurs.general === "noBooks"}
              onChoisir={(l) => {
                const livre = livres.find((x) => x.id === l.id);
                if (livre) setLignes((ls) => [...ls, { livre, quantite: "1", prix: String(livre.prixVente) }]);
                setErreurs({ lignes: new Map() });
              }} />

            {lignes.length > 0 && (
              <ul className="m-0 list-none space-y-2 p-0" aria-label={t("linesLabel")}>
                {lignes.map((l) => {
                  const tl = totalLigne(l);
                  const err = erreurs.lignes.get(l.livre.id);
                  return (
                    <li key={l.livre.id} className={`rounded-lg border px-3 py-2.5 ${err ? "border-[#e8b4b0] bg-[#fdf6f5]" : "border-card-border"}`} data-ligne-vente={l.livre.id}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-page-fg"><bdi>{l.livre.nom}</bdi></div>
                          <div className="text-xs text-page-muted">{tg("inStock", { n: nombre(l.livre.stock) })}</div>
                        </div>
                        <button type="button" className="btn btn-light btn-sm flex size-8 shrink-0 items-center justify-center p-0 text-[#a3302a]" disabled={enCours}
                          onClick={() => setLignes((ls) => ls.filter((x) => x.livre.id !== l.livre.id))} aria-label={t("remove", { name: l.livre.nom })} data-retirer-ligne>
                          <X className="size-4" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="mt-2 grid grid-cols-[minmax(0,6rem)_minmax(0,8rem)_1fr] items-end gap-2">
                        <label className="text-xs text-page-muted">{tg("colQuantity")}
                          <input type="text" inputMode="numeric" dir="ltr" value={l.quantite} disabled={enCours} onChange={(e) => modifier(l.livre.id, "quantite", e.target.value)}
                            className="form-control form-control-sm mt-1 h-9 tabular-nums" data-quantite />
                        </label>
                        <label className="text-xs text-page-muted">{tg("colUnitPrice")}
                          <input type="text" inputMode="decimal" dir="ltr" value={l.prix} disabled={enCours} onChange={(e) => modifier(l.livre.id, "prix", e.target.value)}
                            className="form-control form-control-sm mt-1 h-9 tabular-nums" data-prix />
                        </label>
                        <div className="pb-2 text-end text-sm font-semibold text-page-fg tabular-nums" data-total-ligne>{tl === null ? "—" : montant(tl)}</div>
                      </div>
                      {err && <p className="m-0 mt-1.5 text-xs text-[#a3302a]" role="alert" data-erreur-ligne>{err}</p>}
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Total, commission de DAR AL-TAYSIR et part de la bibliothèque, en direct */}
            <div className="space-y-1.5 rounded-lg border-2 border-[#1b5e3b] bg-[#eef6f1] px-4 py-3" aria-live="polite" data-totaux>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#17533a] uppercase">{t("total")}</span>
                <span className="text-xl font-bold text-[#17533a] tabular-nums" data-total>{montant(total)}</span>
              </div>
              <div className="flex items-center justify-between gap-2 text-sm text-page-fg">
                <span>{t("commissionLine", { rate: taux(commission) })}</span><span className="font-semibold tabular-nums" data-commission>{montant(partage.commission)}</span>
              </div>
              <div className="flex items-center justify-between gap-2 text-sm text-page-fg">
                <span>{t("libraryLine")}</span><span className="font-semibold tabular-nums" data-part-bibliotheque>{montant(partage.bibliotheque)}</span>
              </div>
            </div>
            {erreurs.general && (
              <p className="m-0 flex items-center gap-1.5 rounded-md bg-red-50 px-3 py-2 text-sm text-[#a3302a]" role="alert" data-erreur-generale>
                <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />{t(`errors.${erreurs.general}`)}
              </p>
            )}
          </Modal.Body>
          <Modal.Footer className="gap-2 px-4 py-2.5">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onHide} disabled={enCours}>{t("cancel")}</button>
            <button type="button" className="btn btn-primary btn-sm inline-flex items-center gap-2" onClick={confirmer} disabled={enCours} data-confirmer-vente>
              {enCours && <Spinner animation="border" size="sm" aria-hidden="true" />}
              {enCours ? t("saving") : t("confirm")}
            </button>
          </Modal.Footer>
        </>
      )}
    </Modal>
  );
}
