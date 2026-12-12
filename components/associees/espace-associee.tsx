"use client";

import { useCallback, useEffect, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import Toast from "react-bootstrap/Toast";
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, BookMarked, BookOpen, CalendarDays, Check, Eye, History, Layers, PackagePlus, Pencil, Percent, Phone, Plus, Tag, X } from "lucide-react";
import { ajusterQuantiteAssocie, dernierMouvementAssocie, modifierBibliothequeAssociee, modifierPrixLivreAssocie, mouvementsLivreAssocie } from "@/app/bibliotheques-associees/actions";
import { formaterMontant, uniteMonnaie } from "@/lib/format/montant";
import { dateHeureTransfert, etatStockAssocie, type BibliothequeAssociee, type LivreAssocie, type LivreEntrepotTransferable, type MouvementLivreAssocie, type ReglementAssocie as Reglement } from "@/lib/livres/associees-types";
import { lirePrix } from "@/lib/livres/vente-groupe-types";
import { LogoBibliotheque } from "@/components/autres/bibliotheques-liste";
import { IconeTaille } from "@/components/livres/livre-card";
import { QuantiteModal } from "@/components/livres/quantite-modal";
import { FicheAssocieeModal } from "./fiche-modal";
import { useDateCourte } from "./liste-associees";
import { TransfertModal } from "./transfert-modal";
import { ReglementAssocie } from "./reglement-associe";

type Props = {
  bibliotheque: BibliothequeAssociee;
  /** Livres affichés (après filtres) */
  livres: LivreAssocie[];
  /** Nombre total de livres du catalogue */
  total: number;
  /** Livres de l'Entrepôt proposés au transfert */
  entrepot: LivreEntrepotTransferable[];
  messageVide: string;
  /** Tous les livres du catalogue (sans filtre) : saisie du règlement */
  tousLesLivres: LivreAssocie[];
  /** Règlements enregistrés, du plus récent au plus ancien */
  reglements: Reglement[];
  /** Jours depuis le dernier règlement (serveur) ; null sans règlement */
  joursReglement: number | null;
  /** Barre de filtres (type, état du stock, recherche) */
  children?: ReactNode;
};

type Message = { titre: string; detail?: string; id: number };

/** Badge d'état du stock (mêmes couleurs et textes que les cartes de livres). */
function useBadges() {
  const tl = useTranslations("librairie");
  return {
    disponible: { classe: "bg-[#1b5e3b] text-white", texte: tl("card.available") },
    faible: { classe: "bg-[#f4b740] text-[#3d2a00]", texte: tl("card.lowStock") },
    rupture: { classe: "bg-[#c2413a] text-white", texte: tl("card.outOfStock") },
  };
}

/**
 * Espace d'UNE bibliothèque associée : sa fiche (commission appliquée aux règlements), son
 * catalogue (prix et stock propres), « Ajouter un livre » (transfert depuis
 * l'Entrepôt), quantité (− / +) et prix d'un livre, détails et mouvements, et le
 * règlement des livres vendus (indicateur de jours, Historique, Faire le
 * règlement). Pas de statistiques par bibliothèque.
 */
export function EspaceAssociee({ bibliotheque, livres, total, entrepot, messageVide, tousLesLivres, reglements, joursReglement, children }: Props) {
  const t = useTranslations("associees");
  const tl = useTranslations("librairie");
  const tTypes = useTranslations("common.bookTypes");
  const tc = useTranslations("common");
  const format = useFormatter();
  const locale = useLocale();
  const router = useRouter();
  const dateCourte = useDateCourte();
  const [edition, setEdition] = useState(0);
  const [transfert, setTransfert] = useState(0);
  const [prix, setPrix] = useState<LivreAssocie | null>(null);
  const [details, setDetails] = useState<LivreAssocie | null>(null);
  const [aAjuster, setAAjuster] = useState<LivreAssocie | null>(null);
  // Actions de CETTE bibliothèque (fonctions stables : la fenêtre lit le dernier mouvement une seule fois)
  const ajuster = useCallback((id: number, attendue: number, nouvelle: string) => ajusterQuantiteAssocie(bibliotheque.id, id, attendue, nouvelle), [bibliotheque.id]);
  const dernierMouvement = useCallback((id: number) => dernierMouvementAssocie(bibliotheque.id, id), [bibliotheque.id]);
  const [message, setMessage] = useState<Message | null>(null);
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);
  const pourcentage = `${format.number(bibliotheque.commission, { maximumFractionDigits: 2, numberingSystem: "latn" })}%`;
  const notifier = (titre: string, detail?: string) => setMessage({ titre, detail, id: Date.now() });

  const badge = useBadges();

  return (
    <section className="space-y-6" data-espace="associee" data-bibliotheque-associee={bibliotheque.id}>
      <Link href="/bibliotheques-associees" className="inline-flex items-center gap-1.5 text-sm text-page-muted no-underline hover:text-page-fg" data-retour>
        <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />{t("back")}
      </Link>

      {/* Fiche */}
      <div className="card p-5" data-fiche-associee>
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <LogoBibliotheque bibliotheque={{ id: bibliotheque.id, nom: bibliotheque.nom, logoUrl: null }} taille="size-16" />
            <div className="min-w-0">
              <h1 className="m-0 break-words text-2xl font-bold text-page-fg" data-nom-associee><bdi>{bibliotheque.nom}</bdi></h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-page-muted">
                <span className="inline-flex items-center gap-1.5"><Phone className="size-3.5" aria-hidden="true" />
                  {bibliotheque.telephone ? <span dir="ltr" data-telephone>{bibliotheque.telephone}</span> : <span data-telephone="">{t("noPhone")}</span>}
                </span>
                <span className="inline-flex items-center gap-1.5" data-commission={bibliotheque.commission}><Percent className="size-3.5" aria-hidden="true" />{t("commissionValue", { value: pourcentage })}</span>
                <span className="inline-flex items-center gap-1.5" data-date-creation={bibliotheque.dateCreation}><CalendarDays className="size-3.5" aria-hidden="true" />{t("card.created", { date: dateCourte(bibliotheque.dateCreation) })}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-outline-secondary inline-flex h-10 items-center gap-2 px-3" onClick={() => setEdition(Date.now())} data-modifier-fiche>
              <Pencil className="size-4" aria-hidden="true" />{t("editInfo")}
            </button>
            <Link href={`/bibliotheques-associees/${bibliotheque.id}/transferts`} className="btn btn-outline-secondary inline-flex h-10 items-center gap-2 px-3 no-underline" data-lien-transferts-bibliotheque>
              <History className="size-4" aria-hidden="true" />{t("historyLink")}
            </Link>
            <button type="button" className="btn btn-primary inline-flex h-10 items-center gap-2 px-3" onClick={() => setTransfert(Date.now())} data-ajouter-livre>
              <Plus className="size-4" aria-hidden="true" />{t("addBook")}
            </button>
          </div>
        </div>
        {/* Règlement : jours depuis le dernier, Historique (n), Faire le règlement */}
        <div className="mt-4 border-t border-card-border pt-4">
          <ReglementAssocie bibliotheque={bibliotheque} livres={tousLesLivres} reglements={reglements} joursServeur={joursReglement}
            onRegle={(r) => notifier(t("settlement.successTitle", { date: dateHeureTransfert(r.date) }), t("settlement.successDetail"))} />
        </div>
      </div>

      <div className="flex items-baseline justify-between gap-3">
        <h2 className="m-0 text-lg font-bold text-page-fg">{t("catalogue")}</h2>
        <span className="text-sm text-page-muted tabular-nums" data-total-catalogue={total}>{t("catalogueCount", { n: total, formatted: nombre(total) })}</span>
      </div>

      {children}

      {livres.length === 0 ? (
        <div className="card">
          <div className="card-body flex flex-col items-center gap-2 py-14 text-center" data-catalogue-vide>
            <BookOpen className="size-10 text-page-subtle" aria-hidden="true" />
            <p className="m-0 max-w-md text-sm text-page-muted">{messageVide}</p>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" data-catalogue>
          {livres.map((l) => {
            const etat = etatStockAssocie(l.stock);
            return (
              <article key={l.id} className="card h-full overflow-hidden" data-livre-associe={l.id} data-livre-entrepot={l.livreEntrepotId} data-etat={etat}>
                <div className="card-body flex gap-4 p-4">
                  <div className="flex min-w-0 flex-1 flex-col">
                    <h3 className="m-0 line-clamp-2 text-base font-bold leading-snug text-page-fg" data-titre>{l.nom}</h3>
                    {l.edition && (
                      <p className="m-0 mt-0.5 flex min-w-0 items-start gap-1.5 text-xs leading-5 text-page-muted" data-edition>
                        <BookMarked className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /><bdi className="min-w-0 break-words">{l.edition}</bdi>
                      </p>
                    )}
                    <dl className="m-0 mt-3 space-y-1.5 text-sm">
                      {/* Taille du livre : 1, 2 ou 3 barres pleines (petit / moyen / grand), comme dans les autres espaces */}
                      <div className="flex items-center gap-2">
                        <dt className="sr-only">{tl("card.type")}</dt>
                        <dd className="m-0 flex items-center gap-2" data-type={l.type} title={tTypes(l.type)}>
                          <IconeTaille type={l.type} /><span className="text-xs text-page-muted">{tTypes(l.type)}</span>
                        </dd>
                      </div>
                      <div className="flex items-center gap-2">
                        <dt className="flex items-center text-[#1b5e3b]" title={tl("card.stock")}><Layers className="size-4" aria-hidden="true" /><span className="sr-only">{tl("card.stock")}</span></dt>
                        <dd className="m-0 font-semibold text-page-fg" data-quantite={l.stock}>{tl("books.copiesCount", { count: l.stock, n: nombre(l.stock) })}</dd>
                      </div>
                      <div className="flex items-center gap-2">
                        <dt className="flex items-center text-[#1b5e3b]" title={tl("card.price")}><Tag className="size-4" aria-hidden="true" /><span className="sr-only">{tl("card.price")}</span></dt>
                        <dd className="m-0 whitespace-nowrap font-semibold text-page-fg" data-prix={l.prixVente}>{montant(l.prixVente)}</dd>
                      </div>
                    </dl>
                  </div>
                  {/* Couverture et disponibilité, comme les cartes des autres espaces */}
                  <div className="relative w-24 shrink-0 self-start sm:w-28">
                    <div className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl bg-[#eef2ee] shadow-sm ring-1 ring-black/5">
                      {l.imageUrl ? <img src={l.imageUrl} alt="" className="size-full object-cover" loading="lazy" data-couverture /> : <BookOpen className="size-6 text-page-subtle" aria-hidden="true" />}
                    </div>
                    <span className={`absolute end-1.5 top-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-sm ${badge[etat].classe}`} data-badge-etat>{badge[etat].texte}</span>
                  </div>
                </div>
                {/* Actions en pied de carte, comme les cartes des autres espaces */}
                <div className="card-footer flex items-center gap-2 border-card-border bg-[#fafbfa] px-4 py-3">
                  {/* Quantité − / + : même fenêtre que les autres espaces, stock de CETTE bibliothèque seulement */}
                  <button type="button" className="btn btn-outline-secondary btn-sm inline-flex h-9 flex-1 items-center justify-center gap-1.5" onClick={() => setAAjuster(l)}
                    aria-label={tl("card.adjustLabel", { name: l.nom })} data-ajuster-quantite>
                    <PackagePlus className="size-3.5" aria-hidden="true" />{tl("card.adjust")}
                  </button>
                  <button type="button" className="btn btn-soft btn-sm inline-flex h-9 flex-1 items-center justify-center gap-1.5" onClick={() => setPrix(l)} data-modifier-prix>
                    <Tag className="size-3.5" aria-hidden="true" />{t("book.editPrice")}
                  </button>
                  <button type="button" className="btn btn-light btn-sm inline-flex h-9 flex-1 items-center justify-center gap-1.5" onClick={() => setDetails(l)} data-voir-details>
                    <Eye className="size-3.5" aria-hidden="true" />{t("book.details")}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {edition > 0 && (
        <FicheAssocieeModal key={edition} bibliotheque={bibliotheque} action={modifierBibliothequeAssociee.bind(null, bibliotheque.id)}
          onHide={() => setEdition(0)} onSuccess={(nom) => { setEdition(0); notifier(t("toast.updated", { name: nom })); router.refresh(); }} />
      )}
      {transfert > 0 && (
        <TransfertModal key={transfert} bibliothequeId={bibliotheque.id} nomBibliotheque={bibliotheque.nom} livres={entrepot} onHide={() => setTransfert(0)}
          onSuccess={(r) => {
            setTransfert(0);
            notifier(t("toast.transferred", { books: r.livres, booksFormatted: nombre(r.livres), copies: r.exemplaires, copiesFormatted: nombre(r.exemplaires) }), t("toast.transferDetail"));
            router.refresh();
          }} />
      )}
      {prix && (
        <PrixModal key={prix.id} bibliothequeId={bibliotheque.id} livre={prix} onHide={() => setPrix(null)}
          onSuccess={(nom, p) => { setPrix(null); notifier(t("toast.price", { name: nom, price: montant(p) }), t("toast.priceDetail")); router.refresh(); }} />
      )}
      {details && <DetailsModal key={details.id} bibliothequeId={bibliotheque.id} livre={details} onHide={() => setDetails(null)} />}
      {aAjuster && (
        <QuantiteModal key={aAjuster.id} livre={aAjuster} ajuster={ajuster} dernierMouvement={dernierMouvement} onHide={() => setAAjuster(null)} aide={t("quantityHint")}
          onSuccess={(r, ecart) => {
            setAAjuster(null);
            if (!r.modifiee) { notifier(t("toast.quantityUnchanged", { name: r.nom || aAjuster.nom })); return; }
            notifier(t("toast.quantity", { name: r.nom || aAjuster.nom, delta: `${ecart > 0 ? "+" : "−"}${nombre(Math.abs(ecart))}`, quantity: nombre(r.quantite) }));
            router.refresh();
          }} />
      )}

      <div className="pointer-events-none fixed bottom-4 end-4 z-[1100] w-[min(24rem,calc(100vw-2rem))]" aria-live="polite">
        {message && (
          <Toast key={message.id} show onClose={() => setMessage(null)} delay={6000} autohide className="pointer-events-auto w-full overflow-hidden border-[#cfe3d6] bg-[#eef6f1] shadow-lg" data-notification>
            <div className="flex items-start gap-3 p-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#1b5e3b] text-white"><Check className="size-4" aria-hidden="true" /></span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="m-0 text-sm font-semibold text-page-fg">{message.titre}</p>
                {message.detail && <p className="m-0 mt-0.5 text-xs text-page-muted">{message.detail}</p>}
              </div>
              <button type="button" onClick={() => setMessage(null)} aria-label={tc("close")} className="-me-1 -mt-1 rounded-md p-1 text-page-muted transition-colors hover:bg-black/5 hover:text-page-fg">
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </Toast>
        )}
      </div>
    </section>
  );
}

/* Fenêtre « Modifier le prix » : prix de CETTE bibliothèque uniquement. */
function PrixModal({ bibliothequeId, livre, onHide, onSuccess }: { bibliothequeId: number; livre: LivreAssocie; onHide: () => void; onSuccess: (nom: string, prix: number) => void }) {
  const t = useTranslations("associees");
  const tTypes = useTranslations("common.bookTypes");
  const tc = useTranslations("common");
  const format = useFormatter();
  const locale = useLocale();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);
  const [saisie, setSaisie] = useState(String(livre.prixVente));
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const valide = lirePrix(saisie) <= 9_999_999_999;
  return (
    <Modal show onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true} dialogClassName="sm:max-w-[26rem]" aria-labelledby="prix-titre" data-modale-prix>
      <form noValidate onSubmit={(e) => {
        e.preventDefault();
        if (enCours || !valide) return;
        setErreur(null);
        demarrer(async () => {
          const r = await modifierPrixLivreAssocie(bibliothequeId, livre.id, saisie);
          if (r.statut === "succes") onSuccess(r.nom || livre.nom, r.prix);
          else setErreur(t(`errors.${r.erreur}`));
        });
      }}>
        <Modal.Header closeButton={!enCours} closeLabel={tc("close")} className="px-4 py-3">
          <Modal.Title id="prix-titre" className="text-base font-semibold">{t("price.title")}</Modal.Title>
        </Modal.Header>
        <Modal.Body className="space-y-3 px-4 py-3">
          <p className="m-0 line-clamp-2 text-sm font-semibold text-page-fg">{livre.nom}</p>
          <label className="block">
            <span className="form-label">{t("price.label", { unit: uniteMonnaie(locale) })}</span>
            <input value={saisie} onChange={(e) => { setSaisie(e.target.value); setErreur(null); }} inputMode="decimal" dir="ltr" autoFocus
              className={`form-control ${!valide || erreur ? "is-invalid" : ""}`} data-champ-prix />
          </label>
          {(!valide || erreur) && <p className="m-0 text-sm text-[#a3302a]" role="alert" data-erreur-prix>{erreur ?? t("errors.priceInvalid")}</p>}
          <p className="m-0 text-xs text-page-subtle">{t("price.hint")}</p>
        </Modal.Body>
        <Modal.Footer className="px-4 py-3">
          <button type="button" className="btn btn-outline-secondary" onClick={onHide} disabled={enCours}>{t("cancel")}</button>
          <button type="submit" className="btn btn-primary inline-flex items-center gap-2" disabled={enCours || !valide} data-enregistrer-prix>
            {enCours && <Spinner animation="border" size="sm" aria-hidden="true" />}{t("form.save")}
          </button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}

/* Fenêtre « Détails » : fiche du livre dans cette bibliothèque et ses mouvements (transferts reçus, ventes réglées, ajustements). */
function DetailsModal({ bibliothequeId, livre, onHide }: { bibliothequeId: number; livre: LivreAssocie; onHide: () => void }) {
  const t = useTranslations("associees");
  const tTypes = useTranslations("common.bookTypes");
  const tc = useTranslations("common");
  const format = useFormatter();
  const locale = useLocale();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);
  const badge = useBadges();
  const [mouvements, setMouvements] = useState<MouvementLivreAssocie[] | null | undefined>(undefined);
  useEffect(() => {
    let actif = true;
    mouvementsLivreAssocie(bibliothequeId, livre.id).then((m) => { if (actif) setMouvements(m); }, () => { if (actif) setMouvements(null); });
    return () => { actif = false; };
  }, [bibliothequeId, livre.id]);
  const etat = etatStockAssocie(livre.stock);
  return (
    <Modal show onHide={onHide} centered size="lg" scrollable aria-labelledby="details-titre" data-modale-details>
      <Modal.Header closeButton closeLabel={tc("close")} className="px-4 py-3">
        <Modal.Title id="details-titre" className="text-base font-semibold">{t("details.title")}</Modal.Title>
      </Modal.Header>
      <Modal.Body className="space-y-4 px-4 py-3">
        <div className="flex gap-4">
          <div className="flex aspect-[3/4] w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#eef2ee]">
            {livre.imageUrl ? <img src={livre.imageUrl} alt="" className="size-full object-cover" data-couverture-details /> : <BookOpen className="size-6 text-page-subtle" aria-hidden="true" />}
          </div>
          <dl className="m-0 grid min-w-0 flex-1 grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="col-span-2 mb-1 text-base font-bold text-page-fg" data-titre-details>{livre.nom}</dt>
            <dt className="text-page-muted">{t("details.type")}</dt><dd className="m-0 flex items-center gap-2 font-medium"><IconeTaille type={livre.type} />{tTypes(livre.type)}</dd>
            {livre.edition && <><dt className="text-page-muted">{t("details.edition")}</dt><dd className="m-0 font-medium">{livre.edition}</dd></>}
            <dt className="text-page-muted">{t("book.quantity")}</dt><dd className="m-0 font-bold tabular-nums" data-quantite-details>{nombre(livre.stock)}</dd>
            <dt className="text-page-muted">{t("book.price")}</dt><dd className="m-0 font-bold tabular-nums text-[#17533a]" data-prix-details>{montant(livre.prixVente)}</dd>
            <dt className="text-page-muted">{t("details.state")}</dt><dd className="m-0"><span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge[etat].classe}`}>{badge[etat].texte}</span></dd>
          </dl>
        </div>
        <div>
          <h3 className="m-0 mb-2 text-sm font-bold text-page-fg">{t("details.movements")}</h3>
          {mouvements === undefined ? (
            <div className="flex justify-center py-6"><Spinner animation="border" size="sm" aria-label={t("details.loading")} /></div>
          ) : mouvements === null ? (
            <p className="m-0 text-sm text-[#a3302a]" role="alert">{t("details.loadError")}</p>
          ) : mouvements.length === 0 ? (
            <p className="m-0 text-sm text-page-muted">{t("details.noMovements")}</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-card-border">
              <table className="m-0 w-full text-sm" data-mouvements-livre>
                <thead className="bg-[#f4f6f3] text-xs text-page-muted">
                  <tr><th className="px-3 py-2 text-start font-semibold">{t("history.date")}</th><th className="px-3 py-2 text-start font-semibold">{t("details.movement")}</th>
                    <th className="px-3 py-2 text-end font-semibold">{t("history.quantity")}</th><th className="hidden px-3 py-2 text-end font-semibold sm:table-cell">{t("history.price")}</th>
                    <th className="hidden px-3 py-2 text-end font-semibold sm:table-cell">{t("details.stockAfter")}</th></tr>
                </thead>
                <tbody>
                  {mouvements.map((m) => {
                    const entree = m.sens === "entree";
                    return (
                      <tr key={m.cle} className="border-t border-card-border" data-mouvement={m.cle} data-sens={m.sens}>
                        <td className="whitespace-nowrap px-3 py-2 tabular-nums"><bdi dir="ltr">{dateHeureTransfert(m.date)}</bdi></td>
                        <td className="px-3 py-2">
                          <span className="inline-flex items-center gap-1.5">
                            {entree ? <ArrowDownLeft className="size-4 shrink-0 text-[#1b5e3b]" aria-hidden="true" /> : <ArrowUpRight className="size-4 shrink-0 text-[#a3302a]" aria-hidden="true" />}
                            {m.origine === "ajustement" ? (entree ? t("details.adjustIn") : t("details.adjustOut"))
                              : entree ? t("details.transferIn") : t("details.saleOut")}
                          </span>
                        </td>
                        <td className={`px-3 py-2 text-end font-semibold tabular-nums ${entree ? "text-[#1b5e3b]" : "text-[#a3302a]"}`} dir="ltr">{entree ? "+" : "−"}{nombre(m.quantite)}</td>
                        <td className="hidden whitespace-nowrap px-3 py-2 text-end tabular-nums sm:table-cell">{m.prix === null ? "—" : montant(m.prix)}</td>
                        <td className="hidden px-3 py-2 text-end tabular-nums text-page-muted sm:table-cell">{m.stockApres === null ? "—" : nombre(m.stockApres)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal.Body>
    </Modal>
  );
}
