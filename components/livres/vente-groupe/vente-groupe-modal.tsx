"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { AlertTriangle, CheckCircle2, Download, ExternalLink, FileText, Printer, RotateCcw, ShoppingBag, X } from "lucide-react";
import {
  NOM_CLIENT_MAX,
  arrondir,
  lirePrix,
  lireQuantite,
  nomFichierDate,
  nomFichierPdf,
  telephoneValide,
  type CleErreurPdf,
  type CleErreurVenteGroupe,
  type LivreVendable,
  type ResultatPdf,
  type ResultatVenteGroupe,
  type SaisieVenteGroupe,
  type VenteGroupeEnregistree,
} from "@/lib/livres/vente-groupe-types";
import { ChoixLivres } from "@/components/livres/choix-livres";
import { useGenererPdfVenteGroupe } from "./use-generer-pdf";
import { useGenererRapportVenteEntrepot } from "@/components/entrepot/use-generer-rapport";
import { imprimerPdf, urlPdf, urlTelechargement } from "./imprimer";
import { formaterMontant, uniteMonnaie } from "@/lib/format/montant";

type Ligne = { livre: LivreVendable; quantite: string; prix: string };
type ErreurLigne = { cle: CleErreurVenteGroupe; n?: number };
type EtatPdf =
  | { etat: "generation" }
  | { etat: "envoi" }
  | { etat: "enregistre" }
  | { etat: "erreur"; cle: CleErreurPdf | "pdfGeneration" };

type VenteGroupeModalProps = {
  livres: LivreVendable[];
  vendre: (saisie: SaisieVenteGroupe) => Promise<ResultatVenteGroupe>;
  enregistrerPdf: (id: number, form: FormData) => Promise<ResultatPdf>;
  onHide: () => void;
  /** Adresse des PDF (par défaut : Ma librairie, /librairie/paiements ; Entrepôt : /entrepot/ventes) */
  cheminPdf?: string;
  /** Message « PDF enregistré » propre à l'espace (par défaut : historique des paiements) */
  textePdfEnregistre?: string;
  /** « rapport » (Entrepôt) : Rapport de vente par groupe, boutons « Voir le rapport » / « Télécharger PDF » */
  modeleDocument?: "facture" | "rapport";
};

/**
 * Vente par groupe : un client, plusieurs livres de Ma librairie, UNE vente.
 * Quantité et prix unitaire modifiables par livre (le prix de la fiche ne change pas),
 * totaux recalculés en direct. Après validation : PDF généré, enregistré dans
 * l'historique des paiements, puis ouvrable, téléchargeable et imprimable.
 */
export function VenteGroupeModal({ livres, vendre, enregistrerPdf, onHide, cheminPdf, textePdfEnregistre, modeleDocument = "facture" }: VenteGroupeModalProps) {
  const t = useTranslations("groupSale");
  const tc = useTranslations("common");
  const format = useFormatter();
  const locale = useLocale();
  const [nomClient, setNomClient] = useState("");
  const [telephone, setTelephone] = useState("");
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [stocks, setStocks] = useState<Map<number, number>>(() => new Map(livres.map((l) => [l.id, l.stock])));
  const [erreurs, setErreurs] = useState<{ client?: CleErreurVenteGroupe; telephone?: CleErreurVenteGroupe; livres?: CleErreurVenteGroupe; general?: CleErreurVenteGroupe; lignes: Map<number, ErreurLigne> }>({ lignes: new Map() });
  const [vente, setVente] = useState<VenteGroupeEnregistree | null>(null);
  const [pdf, setPdf] = useState<EtatPdf>({ etat: "generation" });
  const [enCours, startTransition] = useTransition();
  const fichier = useRef<Blob | null>(null);
  const [lienLocal, setLienLocal] = useState<string | null>(null);
  const champClient = useRef<HTMLInputElement>(null);
  const te = useTranslations("entrepot.sales");
  const genererFacture = useGenererPdfVenteGroupe();
  const genererRapport = useGenererRapportVenteEntrepot();
  const rapport = modeleDocument === "rapport";
  const genererPdf = rapport ? genererRapport : genererFacture;
  // Nom du document : rapport de l'Entrepôt = sa date ; facture de Ma librairie = le client
  const nomDocument = (v: VenteGroupeEnregistree) => (rapport ? nomFichierDate(v.date) : nomFichierPdf(v.nomClient));

  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);

  const stockDe = (id: number) => stocks.get(id) ?? 0;
  const totalLigne = (l: Ligne) => {
    const q = lireQuantite(l.quantite), p = lirePrix(l.prix);
    return Number.isFinite(q) && Number.isFinite(p) ? arrondir(q * p) : 0;
  };
  const totalGeneral = arrondir(lignes.reduce((s, l) => s + totalLigne(l), 0));
  const exemplaires = lignes.reduce((s, l) => s + (lireQuantite(l.quantite) || 0), 0);
  const exclus = new Set(lignes.map((l) => l.livre.id));

  useEffect(() => () => { if (lienLocal) URL.revokeObjectURL(lienLocal); }, [lienLocal]);

  const effacerErreurLigne = (id: number) => setErreurs((e) => {
    if (!e.lignes.has(id) && !e.general) return e;
    const m = new Map(e.lignes); m.delete(id);
    return { ...e, lignes: m, general: undefined };
  });
  const ajouter = (livre: LivreVendable) => {
    setLignes((ls) => [...ls, { livre, quantite: "1", prix: String(livre.prixVente) }]);
    setErreurs((e) => ({ ...e, livres: undefined, general: undefined }));
  };
  const modifier = (id: number, champ: "quantite" | "prix", valeur: string) => {
    setLignes((ls) => ls.map((l) => (l.livre.id === id ? { ...l, [champ]: valeur } : l)));
    effacerErreurLigne(id);
  };
  const retirer = (id: number) => { setLignes((ls) => ls.filter((l) => l.livre.id !== id)); effacerErreurLigne(id); };
  /** Liste de choix : un clic coche (ajoute) ou décoche (retire) le livre ; rupture : pas d'ajout. */
  const basculer = (livre: LivreVendable) => {
    if (exclus.has(livre.id)) { retirer(livre.id); return; }
    if (stockDe(livre.id) <= 0) return;
    ajouter(livre);
  };

  /** Contrôles avant envoi (le serveur revérifie tout) ; focus sur la première erreur. */
  const verifier = () => {
    const e: typeof erreurs = { lignes: new Map() };
    const nom = nomClient.trim();
    if (!nom) e.client = "clientRequired"; else if (nom.length > NOM_CLIENT_MAX) e.client = "clientTooLong";
    if (!telephoneValide(telephone.trim())) e.telephone = "phoneInvalid";
    if (lignes.length === 0) e.livres = "noBooks";
    for (const l of lignes) {
      const q = lireQuantite(l.quantite);
      if (!Number.isFinite(q)) e.lignes.set(l.livre.id, { cle: "quantityInvalid" });
      else if (q > stockDe(l.livre.id)) e.lignes.set(l.livre.id, { cle: "stockInsufficient", n: stockDe(l.livre.id) });
      else if (!Number.isFinite(lirePrix(l.prix))) e.lignes.set(l.livre.id, { cle: "priceInvalid" });
    }
    setErreurs(e);
    const premier = e.client ? "[data-champ=client]" : e.telephone ? "[data-champ=telephone]" : e.livres ? "[data-choix-recherche]"
      : e.lignes.size ? `[data-ligne="${[...e.lignes.keys()][0]}"] [aria-invalid=true]` : null;
    if (premier) requestAnimationFrame(() => document.querySelector<HTMLElement>(`.modal.show ${premier}`)?.focus());
    return !premier;
  };

  const produirePdf = async (v: VenteGroupeEnregistree) => {
    try {
      if (!fichier.current) {
        setPdf({ etat: "generation" });
        fichier.current = await genererPdf(v);
      }
    } catch (e) {
      console.error("PDF vente par groupe :", e);
      setPdf({ etat: "erreur", cle: "pdfGeneration" });
      return;
    }
    setPdf({ etat: "envoi" });
    const form = new FormData();
    form.append("pdf", new File([fichier.current], nomDocument(v), { type: "application/pdf" }));
    const r: ResultatPdf = await enregistrerPdf(v.id, form).catch(() => ({ statut: "erreur", erreur: "generic" }));
    if (r.statut === "succes" || r.erreur === "pdfAlreadySaved") { setPdf({ etat: "enregistre" }); return; }
    setLienLocal(URL.createObjectURL(fichier.current)); // le PDF reste téléchargeable même si l'enregistrement a échoué
    setPdf({ etat: "erreur", cle: r.erreur });
  };

  const valider = (e: React.FormEvent) => {
    e.preventDefault();
    if (enCours || !verifier()) return;
    startTransition(async () => {
      const r: ResultatVenteGroupe = await vendre({
        nomClient: nomClient.trim(),
        telephone: telephone.trim(),
        lignes: lignes.map((l) => ({ livreId: l.livre.id, quantite: l.quantite.trim(), prix: l.prix.trim() })),
      }).catch(() => ({ statut: "erreur", erreur: "generic" }));
      if (r.statut === "succes") {
        setVente(r.vente);
        await produirePdf(r.vente);
        return;
      }
      if (r.erreur === "stockInsufficient" && r.livreId !== undefined && r.stockActuel !== undefined) {
        setStocks((s) => new Map(s).set(r.livreId!, r.stockActuel!));
      }
      setErreurs((prev) => {
        const suite = { ...prev, lignes: new Map(prev.lignes) };
        if (r.erreur === "clientRequired" || r.erreur === "clientTooLong") suite.client = r.erreur;
        else if (r.erreur === "phoneInvalid") suite.telephone = r.erreur;
        else if (r.erreur === "noBooks") suite.livres = r.erreur;
        else if (r.livreId !== undefined && lignes.some((l) => l.livre.id === r.livreId)) suite.lignes.set(r.livreId, { cle: r.erreur, n: r.stockActuel });
        else suite.general = r.erreur;
        return suite;
      });
    });
  };

  const messageLigne = (e: ErreurLigne) => (e.cle === "stockInsufficient" ? t("errors.stockInsufficient", { n: nombre(e.n ?? 0) }) : t(`errors.${e.cle}`));
  const occupe = enCours || (vente !== null && (pdf.etat === "generation" || pdf.etat === "envoi"));

  return (
    <Modal show onHide={occupe ? undefined : onHide} centered backdrop={occupe ? "static" : true} size={vente ? "lg" : "xl"} scrollable
      aria-labelledby="vente-groupe-titre" data-modale-vente-groupe>
      <Modal.Header closeButton={!occupe} closeLabel={tc("close")} className="px-4 py-3">
        <Modal.Title id="vente-groupe-titre" className="flex items-center gap-2.5 text-base font-semibold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-[#e8f1eb] text-[#17533a]">
            <ShoppingBag className="size-4" aria-hidden="true" />
          </span>
          {t("title")}
        </Modal.Title>
      </Modal.Header>

      {vente ? (
        // Après la vente : PDF
        <>
          <Modal.Body className="space-y-4 px-4 py-4" data-vente-enregistree={vente.reference}>
            <div className="flex items-start gap-3 rounded-lg border border-[#d3e5da] bg-[#eef6f1] px-3 py-3">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-[#1b5e3b]" aria-hidden="true" />
              <div className="min-w-0 text-sm">
                <p className="m-0 font-semibold text-page-fg">{t("success", { ref: vente.reference })}</p>
                <p className="m-0 mt-0.5 text-page-muted">
                  {t("successDetail", { client: vente.nomClient, total: montant(vente.total), count: vente.lignes.length, n: nombre(vente.lignes.length) })}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-lg border border-card-border px-3 py-3" aria-live="polite">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#fdecea] text-[#c2413a]">
                <FileText className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 text-sm">
                <div className="truncate font-semibold text-page-fg"><bdi>{nomDocument(vente)}</bdi></div>
                {(pdf.etat === "generation" || pdf.etat === "envoi") && (
                  <span className="mt-0.5 flex items-center gap-1.5 text-page-muted">
                    <Spinner animation="border" size="sm" className="size-3.5 border-2" aria-hidden="true" />
                    {pdf.etat === "generation" ? t("pdfGenerating") : t("pdfSaving")}
                  </span>
                )}
                {pdf.etat === "enregistre" && <span className="mt-0.5 block text-[#17533a]" data-pdf-enregistre>{textePdfEnregistre ?? t("pdfSaved")}</span>}
                {pdf.etat === "erreur" && (
                  <span className="mt-0.5 flex items-start gap-1.5 text-[#a3302a]" role="alert" data-pdf-erreur>
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    {t(`errors.${pdf.cle}`)}
                  </span>
                )}
              </div>
            </div>
          </Modal.Body>
          <Modal.Footer className="flex-wrap gap-2 px-4 py-2.5">
            {pdf.etat === "enregistre" && (
              <>
                <a href={urlPdf(vente.id, cheminPdf)} target="_blank" rel="noopener" className="btn btn-outline-secondary btn-sm inline-flex items-center gap-1.5" data-pdf-ouvrir>
                  <ExternalLink className="size-4" aria-hidden="true" />{rapport ? te("viewReport") : t("open")}
                </a>
                <a href={urlTelechargement(vente.id, cheminPdf)} className="btn btn-outline-secondary btn-sm inline-flex items-center gap-1.5" data-pdf-telecharger>
                  <Download className="size-4" aria-hidden="true" />{rapport ? te("downloadReport") : t("download")}
                </a>
                <button type="button" className="btn btn-outline-secondary btn-sm inline-flex items-center gap-1.5" onClick={() => imprimerPdf(urlPdf(vente.id, cheminPdf))} data-pdf-imprimer>
                  <Printer className="size-4" aria-hidden="true" />{t("print")}
                </button>
              </>
            )}
            {pdf.etat === "erreur" && (
              <>
                {lienLocal && (
                  <a href={lienLocal} download={nomDocument(vente)} className="btn btn-outline-secondary btn-sm inline-flex items-center gap-1.5">
                    <Download className="size-4" aria-hidden="true" />{t("download")}
                  </a>
                )}
                <button type="button" className="btn btn-outline-primary btn-sm inline-flex items-center gap-1.5" onClick={() => produirePdf(vente)} data-pdf-reessayer>
                  <RotateCcw className="size-4" aria-hidden="true" />{t("retry")}
                </button>
              </>
            )}
            <button type="button" className="btn btn-primary btn-sm ms-auto" onClick={onHide} disabled={occupe} data-terminer>{t("done")}</button>
          </Modal.Footer>
        </>
      ) : (
        // Saisie de la vente
        <form noValidate onSubmit={valider} className="contents">
          <Modal.Body className="space-y-4 px-4 py-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="vg-client" className="form-label mb-1 text-sm font-medium">{t("client")} <span className="text-[#c2413a]" aria-hidden="true">*</span></label>
                <input ref={champClient} id="vg-client" className={`form-control text-sm ${erreurs.client ? "is-invalid bg-none!" : ""}`} value={nomClient} maxLength={NOM_CLIENT_MAX}
                  onChange={(e) => { setNomClient(e.target.value); setErreurs((x) => ({ ...x, client: undefined })); }}
                  placeholder={t("clientPlaceholder")} required aria-required="true" aria-invalid={!!erreurs.client || undefined}
                  aria-describedby={erreurs.client ? "vg-client-erreur" : undefined} autoComplete="off" data-champ="client" autoFocus />
                {erreurs.client && <div id="vg-client-erreur" className="invalid-feedback block!">{t(`errors.${erreurs.client}`)}</div>}
              </div>
              <div>
                <label htmlFor="vg-telephone" className="form-label mb-1 text-sm font-medium">{t("phone")}</label>
                <input id="vg-telephone" type="tel" dir="ltr" className={`form-control text-sm text-start ${erreurs.telephone ? "is-invalid bg-none!" : ""}`} value={telephone} maxLength={30}
                  onChange={(e) => { setTelephone(e.target.value); setErreurs((x) => ({ ...x, telephone: undefined })); }}
                  placeholder={t("phonePlaceholder")} aria-invalid={!!erreurs.telephone || undefined}
                  aria-describedby={erreurs.telephone ? "vg-telephone-erreur" : undefined} autoComplete="off" data-champ="telephone" />
                {erreurs.telephone && <div id="vg-telephone-erreur" className="invalid-feedback block!">{t(`errors.${erreurs.telephone}`)}</div>}
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            {/* 1) Livres de l'espace : même liste de choix que « Ajouter un livre » des Bibliothèques associées */}
            <div className="min-w-0">
              <ChoixLivres
                livres={livres.map((l) => ({ ...l, stock: stockDe(l.id), prix: l.prixVente }))}
                choisis={exclus}
                onBasculer={(l) => basculer(livres.find((x) => x.id === l.id)!)}
                invalide={!!erreurs.livres}
                textes={{
                  titre: t("listTitle"), recherche: t("addBook"), placeholder: t("searchPlaceholder"),
                  compte: (n, texte) => t("listCount", { n, formatted: texte }),
                  aucunResultat: t("noMatch"), vide: t("noBooksAvailable"), rupture: t("outOfStock"),
                  stock: (texte) => t("inStock", { n: texte }), prix: (texte) => t("listPrice", { price: texte }),
                }}
                attributsLivre={(l) => ({ "data-option-livre": l.id })} />
              {erreurs.livres && <div className="invalid-feedback block!">{t(`errors.${erreurs.livres}`)}</div>}
            </div>

            {/* 2) Livres de la transaction */}
            <section aria-label={t("books")} className="self-start rounded-lg border border-card-border">
              <div className="hidden grid-cols-[minmax(0,1fr)_6rem_8rem_7rem_2rem] gap-3 border-b border-card-border bg-[#f4f6f3] px-3 py-2 text-xs font-semibold text-page-muted sm:grid">
                <span>{t("colBook")}</span>
                <span>{t("colQuantity")}</span>
                <span>{t("colUnitPrice")}</span>
                <span className="text-end">{t("colTotal")}</span>
                <span className="sr-only">{t("colRemove")}</span>
              </div>
              {lignes.length === 0 ? (
                <p className="m-0 px-3 py-6 text-center text-sm text-page-muted" data-vente-vide>{t("empty")}</p>
              ) : (
                <ul className="m-0 list-none divide-y divide-card-border p-0">
                  {lignes.map((l) => {
                    const err = erreurs.lignes.get(l.livre.id);
                    const stock = stockDe(l.livre.id);
                    const qInvalide = err && (err.cle === "quantityInvalid" || err.cle === "stockInsufficient");
                    const pInvalide = err?.cle === "priceInvalid";
                    return (
                      <li key={l.livre.id} className="px-3 py-2.5" data-ligne={l.livre.id}>
                        <div className="grid grid-cols-[1fr_1fr_auto] items-start gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,1fr)_6rem_8rem_7rem_2rem]">
                          <div className="col-span-2 min-w-0 sm:col-span-1">
                            <div className="truncate text-sm font-semibold text-page-fg" title={l.livre.nom}><bdi>{l.livre.nom}</bdi></div>
                            <span className="text-xs text-page-muted" data-prix-initial={l.livre.prixVente}>
                              {t("initialPrice", { price: montant(l.livre.prixVente) })} · {t("inStock", { n: nombre(stock) })}
                            </span>
                          </div>
                          <button type="button" className="btn btn-light btn-sm flex size-8 items-center justify-center p-0 text-[#a3302a] sm:order-last"
                            onClick={() => retirer(l.livre.id)} aria-label={t("remove", { name: l.livre.nom })} title={t("remove", { name: l.livre.nom })} data-retirer>
                            <X className="size-4" aria-hidden="true" />
                          </button>
                          <label className="m-0">
                            <span className="mb-0.5 block text-xs text-page-muted sm:sr-only">{t("colQuantity")}</span>
                            <input type="number" inputMode="numeric" min={1} max={stock} step={1} className={`form-control form-control-sm tabular-nums ${qInvalide ? "is-invalid bg-none!" : ""}`}
                              value={l.quantite} onChange={(e) => modifier(l.livre.id, "quantite", e.target.value)} aria-invalid={qInvalide || undefined}
                              aria-label={`${t("colQuantity")} — ${l.livre.nom}`} data-quantite-ligne />
                          </label>
                          <label className="m-0">
                            <span className="mb-0.5 block text-xs text-page-muted sm:sr-only">{t("colUnitPrice")}</span>
                            <div className="input-group input-group-sm">
                              <input type="text" inputMode="decimal" className={`form-control tabular-nums ${pInvalide ? "is-invalid bg-none!" : ""}`}
                                value={l.prix} onChange={(e) => modifier(l.livre.id, "prix", e.target.value)} aria-invalid={pInvalide || undefined}
                                aria-label={`${t("colUnitPrice")} — ${l.livre.nom}`} data-prix-ligne />
                              <span className="input-group-text text-xs">{uniteMonnaie(locale)}</span>
                            </div>
                          </label>
                          <div className="col-span-3 flex items-center justify-between sm:col-span-1 sm:block sm:pt-1.5 sm:text-end">
                            <span className="text-xs text-page-muted sm:sr-only">{t("colTotal")}</span>
                            <span className="text-sm font-semibold tabular-nums text-page-fg" data-total-ligne={totalLigne(l)}>{montant(totalLigne(l))}</span>
                          </div>
                        </div>
                        {err && <p className="m-0 mt-1 text-xs text-[#a3302a]" role="alert">{messageLigne(err)}</p>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
            </div>

            {erreurs.general && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{t(`errors.${erreurs.general}`)}</div>
            )}
          </Modal.Body>
          <Modal.Footer className="flex-wrap justify-between gap-3 px-4 py-2.5">
            <div className="text-sm" aria-live="polite">
              <span className="text-page-muted">{t("grandTotal")} </span>
              <strong className="text-lg tabular-nums text-[#17533a]" data-total-general={totalGeneral}>{montant(totalGeneral)}</strong>
              <span className="ms-2 text-xs text-page-muted">
                {t("summary", { books: lignes.length, nBooks: nombre(lignes.length), copies: exemplaires, nCopies: nombre(exemplaires) })}
              </span>
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onHide} disabled={enCours}>{tc("cancel")}</button>
              <button type="submit" className="btn btn-primary btn-sm inline-flex items-center gap-1.5" disabled={enCours} data-valider-vente>
                {enCours ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <ShoppingBag className="size-4" aria-hidden="true" />}
                {enCours ? t("submitting") : t("submit")}
              </button>
            </div>
          </Modal.Footer>
        </form>
      )}
    </Modal>
  );
}
