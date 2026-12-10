"use client";

import { useMemo, useState, useTransition } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { BookOpen, Check, PackageCheck, Search, Trash2, Truck } from "lucide-react";
import { transfererVersBibliotheque } from "@/app/bibliotheques-associees/actions";
import { formaterMontant, uniteMonnaie } from "@/lib/format/montant";
import { normaliserRecherche, nomCorrespond } from "@/lib/livres/recherche";
import { arrondir, lirePrix, lireQuantite } from "@/lib/livres/vente-groupe-types";
import { QUANTITE_MAX } from "@/lib/livres/types";
import type { CleErreurTransfert, LivreEntrepotTransferable, ResultatTransfert } from "@/lib/livres/associees-types";

type Ligne = { livreId: number; quantite: string; prix: string };

type Props = {
  bibliothequeId: number;
  nomBibliotheque: string;
  /** Livres de l'Entrepôt (stock et prix actuels, prix actuel dans cette bibliothèque) */
  livres: LivreEntrepotTransferable[];
  onHide: () => void;
  onSuccess: (r: Extract<ResultatTransfert, { statut: "succes" }>) => void;
};

/** Miniature de couverture (ou icône). */
function Couverture({ url, taille = "w-10" }: { url: string | null; taille?: string }) {
  return (
    <span className={`flex aspect-[3/4] ${taille} shrink-0 items-center justify-center overflow-hidden rounded bg-[#eef2ee]`}>
      {url ? <img src={url} alt="" className="size-full object-cover" loading="lazy" data-couverture-transfert /> : <BookOpen className="size-4 text-page-subtle" aria-hidden="true" />}
    </span>
  );
}

/**
 * « Ajouter un livre » : liste des livres de l'Entrepôt (couverture, titre, type,
 * stock et prix de l'Entrepôt), recherche, sélection de plusieurs livres ; pour
 * chacun, quantité à transférer et prix dans cette bibliothèque (proposé : prix de
 * l'Entrepôt, ou prix actuel de la bibliothèque si le livre y est déjà ; modifiable).
 * Validation : un seul transfert, tout ou rien.
 */
export function TransfertModal({ bibliothequeId, nomBibliotheque, livres: livresInitiaux, onHide, onSuccess }: Props) {
  const t = useTranslations("associees.transfer");
  const tTypes = useTranslations("common.bookTypes");
  const tc = useTranslations("common");
  const format = useFormatter();
  const locale = useLocale();
  const [livres, setLivres] = useState(livresInitiaux);
  const [recherche, setRecherche] = useState("");
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [erreur, setErreur] = useState<{ cle: CleErreurTransfert; livreId?: number; stock?: number } | null>(null);
  const [enCours, startTransition] = useTransition();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);

  const parId = useMemo(() => new Map(livres.map((l) => [l.id, l])), [livres]);
  const q = normaliserRecherche(recherche);
  const visibles = livres.filter((l) => nomCorrespond(l.nom, q));
  const choisis = new Set(lignes.map((l) => l.livreId));

  // Contrôle de chaque ligne (affiché en direct ; le serveur et la base revérifient)
  const controle = (l: Ligne): "quantity" | "stock" | "price" | null => {
    const livre = parId.get(l.livreId);
    const quantite = lireQuantite(l.quantite);
    if (!(quantite <= QUANTITE_MAX)) return "quantity";
    if (!livre || quantite > livre.stockEntrepot) return "stock";
    if (!(lirePrix(l.prix) <= 9_999_999_999)) return "price";
    return null;
  };
  const valides = lignes.length > 0 && lignes.every((l) => !controle(l));
  const exemplaires = lignes.reduce((s, l) => s + (Number.isFinite(lireQuantite(l.quantite)) ? lireQuantite(l.quantite) : 0), 0);
  // Total d'une ligne (quantité × prix saisis), recalculé à chaque frappe ; null tant que la saisie est invalide
  const totalLigne = (l: Ligne): number | null => {
    const quantite = lireQuantite(l.quantite), prix = lirePrix(l.prix);
    return Number.isFinite(quantite) && Number.isFinite(prix) ? arrondir(quantite * prix) : null;
  };
  const totalGeneral = arrondir(lignes.reduce((s, l) => s + (totalLigne(l) ?? 0), 0));

  const basculer = (livre: LivreEntrepotTransferable) => {
    setErreur(null);
    if (choisis.has(livre.id)) { setLignes((ls) => ls.filter((l) => l.livreId !== livre.id)); return; }
    if (livre.stockEntrepot <= 0) return;
    setLignes((ls) => [...ls, { livreId: livre.id, quantite: "1", prix: String(livre.prixBibliotheque ?? livre.prixEntrepot) }]);
  };
  const modifier = (livreId: number, champ: "quantite" | "prix", valeur: string) => {
    setErreur(null);
    setLignes((ls) => ls.map((l) => (l.livreId === livreId ? { ...l, [champ]: valeur } : l)));
  };

  const valider = (e: React.FormEvent) => {
    e.preventDefault();
    if (enCours || !valides) return;
    setErreur(null);
    startTransition(async () => {
      const r = await transfererVersBibliotheque(bibliothequeId, lignes);
      if (r.statut === "succes") { onSuccess(r); return; }
      setErreur({ cle: r.erreur, livreId: r.livreId, stock: r.stockActuel });
      // Stock de l'Entrepôt changé entre-temps : on affiche la valeur actuelle
      if (r.livreId !== undefined && r.stockActuel !== undefined) {
        setLivres((ls) => ls.map((l) => (l.id === r.livreId ? { ...l, stockEntrepot: r.stockActuel! } : l)));
      }
    });
  };

  const messageErreur = erreur
    ? t(`errors.${erreur.cle}`, { stock: nombre(erreur.stock ?? 0), name: erreur.livreId ? parId.get(erreur.livreId)?.nom ?? "" : "" })
    : null;

  return (
    <Modal show onHide={enCours ? undefined : onHide} size="xl" centered scrollable backdrop={enCours ? "static" : true} aria-labelledby="transfert-titre" data-modale-transfert>
      <form noValidate onSubmit={valider} className="flex min-h-0 flex-1 flex-col">
        <Modal.Header closeButton={!enCours} closeLabel={tc("close")} className="px-4 py-3">
          <Modal.Title id="transfert-titre" className="flex items-center gap-2.5 text-base font-semibold">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#e8f1eb] text-[#1b5e3b]"><Truck className="size-4" aria-hidden="true" /></span>
            <span className="min-w-0">{t("title")} <span className="text-page-muted">· <bdi>{nomBibliotheque}</bdi></span></span>
          </Modal.Title>
        </Modal.Header>

        <Modal.Body className="grid gap-4 px-4 py-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          {/* 1) Livres de l'Entrepôt */}
          <div className="flex min-h-0 min-w-0 flex-col gap-2" data-liste-entrepot>
            <div className="flex items-center justify-between gap-2">
              <h3 className="m-0 text-sm font-bold text-page-fg">{t("warehouseBooks")}</h3>
              <span className="text-xs text-page-muted tabular-nums">{t("count", { n: visibles.length, formatted: nombre(visibles.length) })}</span>
            </div>
            <label className="relative block">
              <span className="sr-only">{t("search")}</span>
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-page-subtle" aria-hidden="true" />
              <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder={t("searchPlaceholder")} dir="auto"
                className="form-control ps-9" data-recherche-transfert />
            </label>
            {visibles.length === 0 ? (
              <p className="m-0 rounded-lg bg-[#f4f6f3] px-3 py-6 text-center text-sm text-page-muted" data-transfert-aucun>{livres.length ? t("noResults") : t("noWarehouseBooks")}</p>
            ) : (
              <ul className="m-0 max-h-[52vh] list-none space-y-1.5 overflow-y-auto p-0 pe-1" aria-label={t("warehouseBooks")}>
                {visibles.map((l) => {
                  const choisi = choisis.has(l.id);
                  const vide = l.stockEntrepot <= 0;
                  return (
                    <li key={l.id}>
                      <button type="button" onClick={() => basculer(l)} disabled={vide && !choisi} aria-pressed={choisi}
                        className={`flex w-full items-center gap-3 rounded-xl border px-2.5 py-2 text-start transition-colors ${choisi ? "border-[#1b5e3b] bg-[#eef6f1]" : "border-card-border bg-white hover:bg-[#f7f9f7]"} disabled:cursor-not-allowed disabled:opacity-55`}
                        data-livre-entrepot={l.id} data-choisi={choisi || undefined}>
                        <Couverture url={l.imageUrl} />
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 text-sm font-semibold leading-snug text-page-fg">{l.nom}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-page-muted">
                            <span data-type>{tTypes(l.type)}</span>
                            {l.edition && <span className="truncate">· {l.edition}</span>}
                          </span>
                          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
                            <span className={vide ? "font-semibold text-[#c2413a]" : "text-page-muted"} data-stock-entrepot={l.stockEntrepot}>
                              {vide ? t("outOfStock") : t("warehouseStock", { n: nombre(l.stockEntrepot) })}
                            </span>
                            <span className="text-page-muted" data-prix-entrepot={l.prixEntrepot}>{t("warehousePrice", { price: montant(l.prixEntrepot) })}</span>
                          </span>
                          {l.prixBibliotheque !== null && (
                            <span className="mt-1 inline-flex rounded-full bg-[#fff4dc] px-2 py-0.5 text-[11px] font-semibold text-[#7a5200]" data-deja-present>
                              {t("alreadyIn", { price: montant(l.prixBibliotheque) })}
                            </span>
                          )}
                        </span>
                        <span className={`flex size-6 shrink-0 items-center justify-center rounded-md border ${choisi ? "border-[#1b5e3b] bg-[#1b5e3b] text-white" : "border-[#cfd8cf] bg-white"}`} aria-hidden="true">
                          {choisi && <Check className="size-4" />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* 2) Sélection : quantité et prix */}
          <div className="flex min-h-0 min-w-0 flex-col gap-2" data-selection>
            <h3 className="m-0 text-sm font-bold text-page-fg">{t("selection", { n: lignes.length, formatted: nombre(lignes.length) })}</h3>
            {lignes.length === 0 ? (
              <p className="m-0 rounded-lg border border-dashed border-card-border px-3 py-8 text-center text-sm text-page-muted" data-selection-vide>{t("selectHint")}</p>
            ) : (
              <ul className="m-0 max-h-[60vh] list-none space-y-2 overflow-y-auto p-0 pe-1">
                {lignes.map((ligne) => {
                  const livre = parId.get(ligne.livreId)!;
                  const pb = controle(ligne);
                  const enErreur = erreur?.livreId === ligne.livreId;
                  return (
                    <li key={ligne.livreId} className={`rounded-xl border p-3 ${pb || enErreur ? "border-[#e7b4ae] bg-[#fdf6f5]" : "border-card-border bg-white"}`} data-ligne-transfert={ligne.livreId}>
                      <div className="flex items-start gap-3">
                        <Couverture url={livre.imageUrl} taille="w-12" />
                        <div className="min-w-0 flex-1">
                          <p className="m-0 line-clamp-2 text-sm font-semibold text-page-fg" data-titre-ligne>{livre.nom}</p>
                          <p className="m-0 mt-0.5 text-xs text-page-muted">
                            <span data-disponible>{t("available", { n: nombre(livre.stockEntrepot) })}</span> · <span data-prix-entrepot-ligne>{t("warehousePrice", { price: montant(livre.prixEntrepot) })}</span>
                          </p>
                        </div>
                        <button type="button" onClick={() => basculer(livre)} className="btn btn-light btn-sm flex size-8 shrink-0 items-center justify-center rounded-full p-0"
                          aria-label={t("remove", { name: livre.nom })} title={t("remove", { name: livre.nom })} data-retirer-ligne>
                          <Trash2 className="size-4" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                        <label className="block">
                          <span className="mb-1 block text-xs font-medium text-page-muted">{t("quantity")}</span>
                          <input value={ligne.quantite} onChange={(e) => modifier(ligne.livreId, "quantite", e.target.value)} inputMode="numeric" dir="ltr"
                            className={`form-control form-control-sm ${pb === "quantity" || pb === "stock" ? "is-invalid" : ""}`} data-quantite-ligne />
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-xs font-medium text-page-muted">{t("price", { unit: uniteMonnaie(locale) })}</span>
                          <input value={ligne.prix} onChange={(e) => modifier(ligne.livreId, "prix", e.target.value)} inputMode="decimal" dir="ltr"
                            className={`form-control form-control-sm ${pb === "price" ? "is-invalid" : ""}`} data-prix-ligne />
                        </label>
                      </div>
                      <p className="m-0 mt-2 flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg bg-[#f4f6f3] px-2.5 py-1.5 text-xs text-page-muted" data-total-ligne={totalLigne(ligne) ?? ""}>
                        <span className="tabular-nums"><bdi dir="ltr">{totalLigne(ligne) === null ? "—" : `${nombre(lireQuantite(ligne.quantite))} × ${montant(lirePrix(ligne.prix))}`}</bdi></span>
                        <b className="whitespace-nowrap text-sm tabular-nums text-page-fg">{t("lineTotal", { amount: totalLigne(ligne) === null ? "—" : montant(totalLigne(ligne)!) })}</b>
                      </p>
                      <p className={`m-0 mt-1.5 text-xs ${pb ? "font-medium text-[#a3302a]" : "text-page-subtle"}`} data-aide-ligne={pb ?? "ok"}>
                        {pb === "quantity" ? t("errors.quantityInvalid")
                          : pb === "stock" ? t("errors.stockInsufficient", { stock: nombre(livre.stockEntrepot), name: livre.nom })
                          : pb === "price" ? t("errors.priceInvalid")
                          : livre.prixBibliotheque !== null ? t("priceHintExisting") : t("priceHintWarehouse")}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Modal.Body>

        <Modal.Footer className="flex-wrap justify-between gap-2 px-4 py-3">
          <div className="min-w-0 flex-1 text-sm">
            {messageErreur
              ? <p className="m-0 font-medium text-[#a3302a]" role="alert" data-erreur-transfert={erreur?.cle}>{messageErreur}</p>
              : (
                <p className="m-0 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-page-muted" data-resume-transfert>
                  <span>{t("summary", { books: lignes.length, booksFormatted: nombre(lignes.length), copies: exemplaires, copiesFormatted: nombre(exemplaires) })}</span>
                  {lignes.length > 0 && <b className="whitespace-nowrap text-base tabular-nums text-[#17533a]" data-total-general={totalGeneral}>{t("grandTotal", { amount: montant(totalGeneral) })}</b>}
                </p>
              )}
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn btn-outline-secondary" onClick={onHide} disabled={enCours}>{t("cancel")}</button>
            <button type="submit" className="btn btn-primary inline-flex items-center gap-2" disabled={enCours || !valides} data-valider-transfert>
              {enCours ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <PackageCheck className="size-4" aria-hidden="true" />}
              {enCours ? t("submitting") : t("submit")}
            </button>
          </div>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
