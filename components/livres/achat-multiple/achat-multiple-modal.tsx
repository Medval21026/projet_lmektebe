"use client";

import { useId, useMemo, useRef, useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { AlertTriangle, CheckCircle2, ListPlus, Plus, Sparkles, X } from "lucide-react";
import {
  NOM_LIVRE_MAX,
  lirePrix,
  normaliserNomLivre,
  totalGeneral,
  totalLigne,
  typeEstime,
  verifierSaisie,
  type CleErreurAchatMultiple,
  type ResultatAchatMultiple,
  type SaisieAchatMultiple,
} from "@/lib/livres/achat-multiple-types";
import { TYPES_LIVRE, type Livre, type TypeLivre } from "@/lib/livres/types";

type Ligne = { cle: number; nom: string; quantite: string; prix: string; type: TypeLivre | "" };
type Succes = Extract<ResultatAchatMultiple, { statut: "succes" }>;

type Props = {
  /** Livres de Ma librairie (hors réservés) : suggestions de noms et information « même nom » */
  livres: Livre[];
  enregistrer: (saisie: SaisieAchatMultiple) => Promise<ResultatAchatMultiple>;
  onHide: () => void;
};

let compteur = 0;
const ligneVide = (): Ligne => ({ cle: ++compteur, nom: "", quantite: "", prix: "", type: "" });

/**
 * Ajout de plusieurs livres en une opération : une ligne par livre (nom,
 * quantité, prix unitaire), total par ligne et TOTAL GÉNÉRAL recalculés en
 * direct, puis « Confirmer et enregistrer » : un seul achat, tout ou rien.
 * Chaque ligne crée un NOUVEAU livre dans « Les livres de commerce » (type
 * estimé d'après le prix, prix de vente = prix unitaire), même si un livre du
 * même nom existe déjà (choix de l'utilisateur) : celui-ci n'est pas modifié.
 */
export function AchatMultipleModal({ livres, enregistrer, onHide }: Props) {
  const t = useTranslations("multiAdd");
  const tTypes = useTranslations("common.bookTypes");
  const format = useFormatter();
  const id = useId();
  const [lignes, setLignes] = useState<Ligne[]>(() => [ligneVide()]);
  const [erreurs, setErreurs] = useState<{ general?: CleErreurAchatMultiple; lignes: Map<number, CleErreurAchatMultiple[]> }>({ lignes: new Map() });
  const [succes, setSucces] = useState<Succes | null>(null);
  const [enCours, demarrer] = useTransition();
  const zone = useRef<HTMLDivElement>(null);

  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", minimumFractionDigits: 0, maximumFractionDigits: 2, numberingSystem: "latn" });

  // Livre déjà enregistré sous ce nom (information seulement : il n'est pas modifié)
  const parNom = useMemo(() => {
    const m = new Map<string, Livre>();
    [...livres].sort((a, b) => a.id - b.id).forEach((l) => { const c = normaliserNomLivre(l.nom); if (!m.has(c)) m.set(c, l); });
    return m;
  }, [livres]);
  const existant = (nom: string) => parNom.get(normaliserNomLivre(nom));
  const total = totalGeneral(lignes);
  const lignesCompletes = lignes.filter((l) => totalLigne(l.quantite, l.prix) !== null && l.nom.trim()).length;

  const modifier = (cle: number, champ: "nom" | "quantite" | "prix" | "type", valeur: string) => {
    setLignes((ls) => ls.map((l) => {
      if (l.cle !== cle) return l;
      return { ...l, [champ]: valeur } as Ligne;
    }));
    const index = lignes.findIndex((l) => l.cle === cle);
    if (erreurs.lignes.has(index) || erreurs.general) setErreurs((e) => { const m = new Map(e.lignes); m.delete(index); return { lignes: m }; });
  };
  const ajouter = () => {
    setLignes((ls) => [...ls, ligneVide()]);
    // Focus sur le nom de la nouvelle ligne
    requestAnimationFrame(() => zone.current?.querySelector<HTMLInputElement>("[data-ligne-achat]:last-child [data-nom]")?.focus());
  };
  const supprimer = (cle: number) => {
    setLignes((ls) => (ls.length > 1 ? ls.filter((l) => l.cle !== cle) : [ligneVide()]));
    setErreurs({ lignes: new Map() });
  };

  const confirmer = () => {
    if (enCours) return;
    const saisie = lignes.map((l) => ({ nom: l.nom, quantite: l.quantite, prix: l.prix, type: l.type }));
    const v = verifierSaisie(saisie);
    if (v.general || v.lignes.length) {
      const m = new Map<number, CleErreurAchatMultiple[]>();
      v.lignes.forEach((e) => m.set(e.index, [...(m.get(e.index) ?? []), e.erreur]));
      setErreurs({ general: v.general, lignes: m });
      return;
    }
    demarrer(async () => {
      const r: ResultatAchatMultiple = await enregistrer({ lignes: saisie }).catch(() => ({ statut: "erreur", erreur: "generic" }));
      if (r.statut === "succes") { setSucces(r); return; }
      const m = new Map<number, CleErreurAchatMultiple[]>();
      r.lignes?.forEach((e) => m.set(e.index, [...(m.get(e.index) ?? []), e.erreur]));
      setErreurs({ general: r.lignes?.length ? undefined : r.erreur, lignes: m });
    });
  };

  const recommencer = () => { setSucces(null); setLignes([ligneVide()]); setErreurs({ lignes: new Map() }); };

  return (
    <Modal show onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true} size="xl" scrollable fullscreen="sm-down"
      aria-labelledby={`${id}-titre`} data-modale-achat-multiple>
      <Modal.Header closeButton={!enCours} closeLabel={t("cancel")} className="px-4 py-3">
        <Modal.Title id={`${id}-titre`} className="flex items-center gap-2.5 text-base font-semibold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-[#e8f5ee] text-[#1d6b43]">
            <ListPlus className="size-4" aria-hidden="true" />
          </span>
          {t("title")}
        </Modal.Title>
      </Modal.Header>

      {succes ? (
        <>
          <Modal.Body className="px-4 py-4" data-achat-enregistre={succes.achatId}>
            <div className="flex items-start gap-3 rounded-lg border border-[#cfe8da] bg-[#f1f9f4] px-3 py-3" role="status">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-[#22804f]" aria-hidden="true" />
              <div className="min-w-0 text-sm">
                <p className="m-0 font-semibold text-page-fg">{t("success", { n: succes.livres, formatted: nombre(succes.livres) })}</p>
                <p className="m-0 mt-0.5 text-page-muted">
                  {t("successDetail", { copies: succes.exemplaires, copiesFormatted: nombre(succes.exemplaires), created: succes.livresCrees, createdFormatted: nombre(succes.livresCrees) })}
                </p>
                <p className="m-0 mt-2 text-base font-bold text-[#1d6b43]" data-total-enregistre>{t("successTotal", { total: montant(succes.total) })}</p>
              </div>
            </div>
          </Modal.Body>
          <Modal.Footer className="gap-2 px-4 py-2.5">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={recommencer} data-recommencer>{t("again")}</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={onHide} data-fermer>{t("close")}</button>
          </Modal.Footer>
        </>
      ) : (
        <>
          <Modal.Body className="space-y-3 px-3 py-3 sm:px-4" ref={zone}>
            <p className="m-0 text-sm text-page-muted">{t("hint")}</p>
            <datalist id={`${id}-livres`}>
              {livres.map((l) => <option key={l.id} value={l.nom} />)}
            </datalist>

            {/* En-têtes de colonnes (ordinateur) */}
            <div className="hidden grid-cols-[minmax(0,1fr)_6rem_8rem_8rem_2rem] gap-2 px-1 text-xs font-semibold text-page-muted md:grid" aria-hidden="true">
              <span>{t("book")}</span><span>{t("quantity")}</span><span>{t("unitPrice")}</span><span className="text-end">{t("lineTotal")}</span><span />
            </div>

            <ol className="m-0 list-none space-y-2 p-0" aria-label={t("linesLabel")}>
              {lignes.map((l, index) => {
                const memeNom = l.nom.trim() ? existant(l.nom) : undefined;
                const totalL = totalLigne(l.quantite, l.prix);
                const prix = lirePrix(l.prix);
                const auto = Number.isFinite(prix) ? typeEstime(prix) : null;
                const errs = erreurs.lignes.get(index) ?? [];
                const err = (c: CleErreurAchatMultiple[]) => errs.find((e) => c.includes(e));
                const errNom = err(["nameRequired", "nameTooLong"]), errQte = err(["quantityInvalid"]), errPrix = err(["priceInvalid"]);
                const n = index + 1;
                return (
                  <li key={l.cle} className={`rounded-lg border px-2.5 py-2.5 md:px-1 md:py-1.5 ${errs.length ? "border-[#e8b4b0] bg-[#fdf6f5]" : "border-card-border md:border-transparent"}`} data-ligne-achat={index}>
                    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2 md:grid-cols-[minmax(0,1fr)_6rem_8rem_8rem_2rem] md:items-start">
                      <div className="col-span-2 md:col-span-1">
                        <label htmlFor={`${id}-nom-${l.cle}`} className="form-label mb-1 text-xs font-medium md:sr-only">{t("bookN", { n })}</label>
                        <input id={`${id}-nom-${l.cle}`} type="text" list={`${id}-livres`} autoComplete="off" maxLength={NOM_LIVRE_MAX} dir="auto"
                          className={`form-control h-10 text-sm ${errNom ? "is-invalid" : ""}`} placeholder={t("namePlaceholder")} value={l.nom}
                          aria-label={t("bookN", { n })} aria-invalid={!!errNom || undefined} disabled={enCours}
                          onChange={(e) => modifier(l.cle, "nom", e.target.value)} data-nom />
                      </div>
                      <div>
                        <label htmlFor={`${id}-qte-${l.cle}`} className="form-label mb-1 text-xs font-medium md:sr-only">{t("quantity")}</label>
                        <input id={`${id}-qte-${l.cle}`} type="text" inputMode="numeric" dir="ltr" className={`form-control h-10 text-sm tabular-nums ${errQte ? "is-invalid" : ""}`}
                          placeholder="0" value={l.quantite} aria-invalid={!!errQte || undefined} disabled={enCours}
                          aria-label={`${t("quantity")} — ${t("bookN", { n })}`}
                          onChange={(e) => modifier(l.cle, "quantite", e.target.value)} data-quantite />
                      </div>
                      <div>
                        <label htmlFor={`${id}-prix-${l.cle}`} className="form-label mb-1 text-xs font-medium md:sr-only">{t("unitPrice")}</label>
                        {/* Prix et suffixe « MRU » dans le même sens (LTR), aussi en arabe */}
                        <div className="relative" dir="ltr">
                          <input id={`${id}-prix-${l.cle}`} type="text" inputMode="decimal" dir="ltr" className={`form-control h-10 pe-12 text-sm tabular-nums ${errPrix ? "is-invalid bg-none!" : ""}`}
                            placeholder="0" value={l.prix} aria-invalid={!!errPrix || undefined} disabled={enCours}
                            aria-label={`${t("unitPrice")} — ${t("bookN", { n })}`}
                            onChange={(e) => modifier(l.cle, "prix", e.target.value)} data-prix />
                          <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs text-page-subtle">MRU</span>
                        </div>
                      </div>
                      <div className="col-span-2 flex items-center justify-between gap-2 md:col-span-1 md:block md:h-10 md:pt-2.5 md:text-end">
                        <span className="text-xs text-page-muted md:hidden">{t("lineTotal")}</span>
                        <span className="text-sm font-semibold text-page-fg tabular-nums" data-total-ligne>{totalL === null ? "—" : montant(totalL)}</span>
                      </div>
                      <button type="button" className="btn btn-light btn-sm col-span-2 flex h-8 items-center justify-center gap-1.5 text-[#a3302a] hover:bg-red-50 md:col-span-1 md:mt-1 md:size-8 md:p-0"
                        onClick={() => supprimer(l.cle)} disabled={enCours} aria-label={t("removeLine", { n })} title={t("removeLine", { n })} data-supprimer-ligne>
                        <X className="size-4" aria-hidden="true" /><span className="text-xs md:hidden">{t("remove")}</span>
                      </button>
                    </div>

                    {/* Nouveau livre (livres de commerce, type estimé d'après le prix) ; information si le nom existe déjà */}
                    {l.nom.trim() && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 px-0.5 text-xs" data-nouveau-livre>
                        <span className="inline-flex items-center gap-1 rounded bg-[#fff6e0] px-1.5 py-0.5 font-medium text-[#7a5600]">
                          <Sparkles className="size-3" aria-hidden="true" />{t("newBook")}
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-page-muted">
                          {t("type")}
                          <select className="form-select form-select-sm h-7 w-auto py-0 text-xs" value={l.type} disabled={enCours}
                            onChange={(e) => modifier(l.cle, "type", e.target.value)} data-type>
                            <option value="">{auto ? t("typeAuto", { type: tTypes(auto) }) : t("typeAutoEmpty")}</option>
                            {TYPES_LIVRE.map((ty) => <option key={ty} value={ty}>{tTypes(ty)}</option>)}
                          </select>
                        </label>
                        <span className="text-page-muted">{t("newBookDetail", { price: Number.isFinite(prix) ? montant(prix) : "—" })}</span>
                        {memeNom && (
                          <span className="basis-full text-page-muted" data-meme-nom>
                            {t("sameName", { stock: nombre(memeNom.stock), price: montant(memeNom.prixVente) })}
                          </span>
                        )}
                      </div>
                    )}
                    {errs.length > 0 && (
                      <p className="m-0 mt-1.5 px-0.5 text-xs text-[#a3302a]" role="alert" data-erreur-ligne>
                        {[...new Set(errs)].map((e) => t(`errors.${e}`)).join(" · ")}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>

            <button type="button" className="btn btn-outline-primary btn-sm inline-flex items-center gap-1.5" onClick={ajouter} disabled={enCours} data-ajouter-ligne>
              <Plus className="size-4" aria-hidden="true" />{t("addLine")}
            </button>

            {/* TOTAL GÉNÉRAL, juste sous les lignes */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-[#22804f] bg-[#f1f9f4] px-4 py-3" aria-live="polite" data-total-general>
              <div>
                <div className="text-sm font-bold tracking-wide text-[#1d6b43] uppercase">{t("grandTotal")}</div>
                <div className="text-xs text-page-muted">{t("grandTotalDetail", { n: lignesCompletes, formatted: nombre(lignesCompletes) })}</div>
              </div>
              <div className="text-2xl font-bold text-[#1d6b43] tabular-nums" data-montant-total>{montant(total)}</div>
            </div>

            {erreurs.general && (
              <p className="m-0 flex items-center gap-1.5 rounded-md bg-red-50 px-3 py-2 text-sm text-[#a3302a]" role="alert" data-erreur-generale>
                <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />{t(`errors.${erreurs.general}`)}
              </p>
            )}
          </Modal.Body>
          <Modal.Footer className="flex-wrap items-center gap-2 px-4 py-2.5">
            <span className="me-auto text-sm text-page-fg" data-a-confirmer>
              {t.rich("toConfirm", { total: montant(total), b: (c) => <strong className="tabular-nums">{c}</strong> })}
            </span>
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onHide} disabled={enCours}>{t("cancel")}</button>
            <button type="button" className="btn btn-primary btn-sm inline-flex items-center gap-2" onClick={confirmer} disabled={enCours} data-confirmer>
              {enCours && <Spinner animation="border" size="sm" aria-hidden="true" />}
              {enCours ? t("saving") : t("confirm")}
            </button>
          </Modal.Footer>
        </>
      )}
    </Modal>
  );
}
