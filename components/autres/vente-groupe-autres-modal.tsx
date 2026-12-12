"use client";

import { useMemo, useState, useTransition } from "react";
import { useFormatter, useTranslations, useLocale } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { AlertTriangle, CheckCircle2, ShoppingBag, X } from "lucide-react";
import { ChoixLivres } from "@/components/livres/choix-livres";
import { lirePrix, lireQuantite } from "@/lib/livres/vente-groupe-types";
import {
  partagerMontant,
  type CleErreurVenteGroupeAutres,
  type LigneVenteGroupeAutres,
  type ResultatVenteGroupeAutres,
} from "@/lib/livres/autres-types";
import type { Livre } from "@/lib/livres/types";
import { formaterMontant, uniteMonnaie } from "@/lib/format/montant";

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
  const locale = useLocale();
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [erreurs, setErreurs] = useState<{ general?: CleErreurVenteGroupeAutres; lignes: Map<number, string> }>({ lignes: new Map() });
  const [succes, setSucces] = useState<Succes | null>(null);
  const [enCours, demarrer] = useTransition();

  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);
  const taux = (n: number) => `${format.number(n, { maximumFractionDigits: 2, numberingSystem: "latn" })} %`;

  const exclus = useMemo(() => new Set(lignes.map((l) => l.livre.id)), [lignes]);
  const totalLigne = (l: Ligne) => { const q = lireQuantite(l.quantite), p = lirePrix(l.prix); return Number.isFinite(q) && Number.isFinite(p) ? (q * centimes(p)) / 100 : null; };
  const total = lignes.reduce((s, l) => s + centimes(totalLigne(l) ?? 0), 0) / 100;
  const partage = partagerMontant(total, commission);

  const modifier = (id: number, champ: "quantite" | "prix", valeur: string) => {
    setLignes((ls) => ls.map((l) => (l.livre.id === id ? { ...l, [champ]: valeur } : l)));
    setErreurs((e) => { const m = new Map(e.lignes); m.delete(id); return { lignes: m }; });
  };
  const retirer = (id: number) => {
    setLignes((ls) => ls.filter((l) => l.livre.id !== id));
    setErreurs((e) => { const m = new Map(e.lignes); m.delete(id); return { lignes: m }; });
  };
  /** Liste de choix (comme Ma librairie) : un clic coche (ajoute) ou décoche (retire) le livre ; rupture : pas d'ajout. */
  const basculer = (livre: Livre) => {
    if (exclus.has(livre.id)) { retirer(livre.id); return; }
    if (livre.stock <= 0) return;
    setLignes((ls) => [...ls, { livre, quantite: "1", prix: String(livre.prixVente) }]);
    setErreurs({ lignes: new Map() });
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
    <Modal show onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true} size={succes ? "lg" : "xl"} scrollable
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

            <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
              {/* 1) Livres de CETTE bibliothèque : même liste de choix que la vente par groupe de Ma librairie */}
              <div className="min-w-0">
                <ChoixLivres
                  livres={livres.map((l) => ({ ...l, prix: l.prixVente }))}
                  choisis={exclus}
                  onBasculer={(l) => basculer(livres.find((x) => x.id === l.id)!)}
                  invalide={erreurs.general === "noBooks"}
                  textes={{
                    titre: tg("listTitle"), recherche: tg("addBook"), placeholder: tg("searchPlaceholder"),
                    compte: (n, texte) => tg("listCount", { n, formatted: texte }),
                    aucunResultat: tg("noMatch"), vide: tg("noBooksAvailable"), rupture: tg("outOfStock"),
                    stock: (texte) => tg("inStock", { n: texte }), prix: (texte) => tg("listPrice", { price: texte }),
                  }}
                  attributsLivre={(l) => ({ "data-option-livre": l.id })} />
              </div>

              {/* 2) Livres de la vente : même présentation que Ma librairie (prix et stock de CETTE bibliothèque) */}
              <section aria-label={t("linesLabel")} className="self-start rounded-lg border border-card-border" data-lignes-vente-autres>
                <div className="hidden grid-cols-[minmax(0,1fr)_6rem_8rem_7rem_2rem] gap-3 border-b border-card-border bg-[#f4f6f3] px-3 py-2 text-xs font-semibold text-page-muted sm:grid">
                  <span>{tg("colBook")}</span>
                  <span>{tg("colQuantity")}</span>
                  <span>{tg("colUnitPrice")}</span>
                  <span className="text-end">{tg("colTotal")}</span>
                  <span className="sr-only">{tg("colRemove")}</span>
                </div>
                {lignes.length === 0 ? (
                  <p className="m-0 px-3 py-6 text-center text-sm text-page-muted" data-vente-vide>{tg("empty")}</p>
                ) : (
                  <ul className="m-0 list-none divide-y divide-card-border p-0">
                    {lignes.map((l) => {
                      const tl = totalLigne(l);
                      const err = erreurs.lignes.get(l.livre.id);
                      return (
                        <li key={l.livre.id} className={`px-3 py-2.5 ${err ? "bg-[#fdf6f5]" : ""}`} data-ligne-vente={l.livre.id}>
                          <div className="grid grid-cols-[1fr_1fr_auto] items-start gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,1fr)_6rem_8rem_7rem_2rem]">
                            <div className="col-span-2 min-w-0 sm:col-span-1">
                              <div className="truncate text-sm font-semibold text-page-fg" title={l.livre.nom}><bdi>{l.livre.nom}</bdi></div>
                              <span className="text-xs text-page-muted" data-prix-initial={l.livre.prixVente}>
                                {tg("initialPrice", { price: montant(l.livre.prixVente) })} · {tg("inStock", { n: nombre(l.livre.stock) })}
                              </span>
                            </div>
                            <button type="button" className="btn btn-light btn-sm flex size-8 items-center justify-center p-0 text-[#a3302a] sm:order-last" disabled={enCours}
                              onClick={() => retirer(l.livre.id)} aria-label={t("remove", { name: l.livre.nom })} title={t("remove", { name: l.livre.nom })} data-retirer-ligne>
                              <X className="size-4" aria-hidden="true" />
                            </button>
                            <label className="m-0">
                              <span className="mb-0.5 block text-xs text-page-muted sm:sr-only">{tg("colQuantity")}</span>
                              <input type="number" inputMode="numeric" min={1} max={l.livre.stock} step={1} value={l.quantite} disabled={enCours}
                                onChange={(e) => modifier(l.livre.id, "quantite", e.target.value)} aria-invalid={!!err || undefined}
                                aria-label={`${tg("colQuantity")} — ${l.livre.nom}`} className={`form-control form-control-sm tabular-nums ${err ? "is-invalid bg-none!" : ""}`} data-quantite />
                            </label>
                            <label className="m-0">
                              <span className="mb-0.5 block text-xs text-page-muted sm:sr-only">{tg("colUnitPrice")}</span>
                              <div className="input-group input-group-sm">
                                <input type="text" inputMode="decimal" value={l.prix} disabled={enCours} onChange={(e) => modifier(l.livre.id, "prix", e.target.value)}
                                  aria-label={`${tg("colUnitPrice")} — ${l.livre.nom}`} className="form-control tabular-nums" data-prix />
                                <span className="input-group-text text-xs">{uniteMonnaie(locale)}</span>
                              </div>
                            </label>
                            <div className="col-span-3 flex items-center justify-between sm:col-span-1 sm:block sm:pt-1.5 sm:text-end">
                              <span className="text-xs text-page-muted sm:sr-only">{tg("colTotal")}</span>
                              <span className="text-sm font-semibold tabular-nums text-page-fg" data-total-ligne>{tl === null ? "—" : montant(tl)}</span>
                            </div>
                          </div>
                          {err && <p className="m-0 mt-1 text-xs text-[#a3302a]" role="alert" data-erreur-ligne>{err}</p>}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>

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
