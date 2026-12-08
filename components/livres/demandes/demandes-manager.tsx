"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import Toast from "react-bootstrap/Toast";
import { Ban, BookPlus, CalendarDays, Check, ClipboardList, Eye, PackageOpen, Pencil, Phone, Plus, ShoppingBag, ShoppingCart, X } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { EtatVide } from "@/components/ui/etat-vide";
import Spinner from "react-bootstrap/Spinner";
import {
  acheterDemandeClient, ajouterAuxLivresCommerce, annulerDemandeClient, creerDemandeClient, libererResteDemandeClient, modifierDemandeClient, supprimerDemandeClient, vendreDemandeClient,
} from "@/app/librairie/demandes-clients/actions";
import { peutAjouterCommerce, peutLibererReste, peutModifier, peutSupprimer, type CleErreurDemande, type DemandeClient } from "@/lib/livres/demandes-types";
import { VenteModal } from "../vente-modal";
import { AchatDemandeModal } from "./achat-demande-modal";
import { AnnulerDemandeModal } from "./annuler-demande-modal";
import { DemandeFormModal } from "./demande-form-modal";
import { DetailsDemandeModal } from "./details-demande-modal";
import { LibererResteModal } from "./liberer-reste-modal";
import { SupprimerDemandeModal } from "./supprimer-demande-modal";
import { StatutDemandeBadge, useFormats } from "./statut-demande";
import type { StatutDemande } from "@/lib/livres/demandes-types";

/** Pastille d'initiale de chaque demande, teintée selon son état */
const TEINTE_AVATAR: Record<StatutDemande, string> = {
  en_attente: "bg-[#fbf1dc] text-[#8a5a00]",
  achete: "bg-[#e7eef9] text-[#2b5fb4]",
  partiellement_livre: "bg-[#fdf0e1] text-[#9a5300]",
  termine: "bg-[#e8f1eb] text-[#1b5e3b]",
  annule: "bg-[#fbe9e7] text-[#b23b31]",
};

/** Message stocké par clé : traduit à l'affichage (suit un changement de langue). */
type CleToast = "created" | "bought" | "boughtExtraAdded" | "boughtExtraKept" | "sold" | "soldDetail" | "cancelled" | "cancelledFreed" | "released" | "releasedDetail" | "updated" | "deleted" | "addedToCommerce" | "addedToCommerceDetail";
type Message = { cle: CleToast; valeurs: Record<string, string | number> };
type Notification = { id: number; titre: Message; detail?: Message };
type Ouverte =
  | { type: "nouvelle" }
  | { type: "modification" | "achat" | "vente" | "annulation" | "liberation" | "suppression" | "details"; demande: DemandeClient };

type DemandesManagerProps = {
  titre: string;
  description: string;
  /** Tuiles de statistiques sous l'en-tête */
  statistiques?: ReactNode;
  /** Filtres (états, recherche) entre l'en-tête et la liste */
  children?: ReactNode;
  demandes: DemandeClient[];
  messageVide: string;
};

/** Achats pour clients : liste des demandes, actions selon l'état, modales et notifications. */
export function DemandesManager({ titre, description, statistiques, children, demandes, messageVide }: DemandesManagerProps) {
  const t = useTranslations("clientOrders");
  const tc = useTranslations("common");
  const { nombre, montant, date } = useFormats();
  const [ouverte, setOuverte] = useState<Ouverte | null>(null);
  const [notification, setNotification] = useState<Notification | null>(null);
  const fermer = () => setOuverte(null);
  // Ajout direct aux « Livres de commerce » (sans modale) : demande en cours et erreur par ligne
  const [ajoutEnCours, startAjout] = useTransition();
  const [ajout, setAjout] = useState<{ id: number; erreur: CleErreurDemande | null } | null>(null);
  const ajouterCommerce = (d: DemandeClient) => {
    setAjout({ id: d.id, erreur: null });
    startAjout(async () => {
      const r = await ajouterAuxLivresCommerce(d.id);
      if (r.statut === "succes") { setAjout(null); notifier({ cle: "addedToCommerce", valeurs: { name: r.nomLivre } }, { cle: "addedToCommerceDetail", valeurs: {} }); }
      else setAjout({ id: d.id, erreur: r.erreur });
    });
  };
  const notifier = (titre: Message, detail?: Message) => setNotification({ id: Date.now(), titre, detail });

  return (
    <section className="space-y-6">
      <PageHeader titre={titre} description={description}
        actions={
          <button type="button" className="btn btn-primary inline-flex h-11 shrink-0 items-center gap-2 px-5" onClick={() => setOuverte({ type: "nouvelle" })} data-action="nouvelle-demande">
            <Plus className="size-4" aria-hidden="true" />
            {t("newRequest")}
          </button>
        } />

      {statistiques}

      {children}

      {demandes.length === 0 ? (
        <EtatVide icone={ClipboardList} message={<span data-demandes-vide>{messageVide}</span>} />
      ) : (
        <ul className="m-0 list-none space-y-3 p-0" aria-label={t("listLabel")}>
          {demandes.map((d) => {
            const progression = Math.min(1, d.quantiteVendue / d.quantiteDemandee);
            // Terminée sans exemplaire réservé restant : plus rien à vendre (bouton masqué plutôt que grisé)
            const peutVendre = d.livre !== null && d.statut !== "annule" && d.statut !== "en_attente" && d.dateCloture === null
              && (d.statut !== "termine" || d.livre.stock > 0);
            const peutLiberer = peutLibererReste(d);
            const peutAnnuler = d.statut === "en_attente" || d.statut === "achete";
            return (
              <li key={d.id} className="card" data-demande-id={d.id} data-statut={d.statut}>
                <div className="card-body flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center">
                  {/* Initiale, livre, état, téléphone et date */}
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <span className={`flex size-12 shrink-0 items-center justify-center rounded-xl text-lg font-bold ${TEINTE_AVATAR[d.statut]}`} aria-hidden="true">
                      {Array.from(d.nomLivre.trim())[0]?.toUpperCase() ?? "?"}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="m-0 min-w-0 text-lg font-bold text-page-fg"><bdi>{d.nomLivre}</bdi></h3>
                        <StatutDemandeBadge statut={d.statut} />
                      </div>
                      <p className="m-0 mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-page-muted">
                        {d.telephone
                          ? <span className="inline-flex items-center gap-1.5"><Phone className="size-3.5" aria-hidden="true" /><span className="sr-only">{t("row.phone")} : </span><bdi dir="ltr" data-telephone>{d.telephone}</bdi></span>
                          : <span>{t("row.noPhone")}</span>}
                        <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-3.5" aria-hidden="true" />{t("row.requestedOn", { date: date(d.dateDemande) })}</span>
                        {d.prixConvenu !== null && <span className="font-medium text-page-fg">{t("row.agreedPrice", { price: montant(d.prixConvenu) })}</span>}
                      </p>
                    </div>
                  </div>

                  {/* Livraison au client */}
                  <div className="w-full shrink-0 lg:w-56">
                    <p className="m-0 flex justify-between gap-2 text-sm text-page-muted">
                      <span data-livres={`${d.quantiteVendue}/${d.quantiteDemandee}`}>{t("row.delivered", { sold: nombre(d.quantiteVendue), requested: nombre(d.quantiteDemandee) })}</span>
                      {d.livre && d.statut !== "annule" && d.dateCloture === null && (d.statut !== "termine" || d.livre.stock > 0) && <span>{t("row.inStock", { n: nombre(d.livre.stock) })}</span>}
                    </p>
                    <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[#e6ebe6]" aria-hidden="true">
                      {progression > 0 && <div className="h-full rounded-full bg-[#1b5e3b]" style={{ width: `${progression * 100}%` }} />}
                    </div>
                  </div>

                  {/* Actions selon l'état */}
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {d.statut === "en_attente" && (
                      <button type="button" className="btn btn-primary inline-flex h-10 items-center gap-1.5" onClick={() => setOuverte({ type: "achat", demande: d })} data-action="acheter">
                        <ShoppingBag className="size-4" aria-hidden="true" />{t("actions.buy")}
                      </button>
                    )}
                    {peutVendre && (
                      <button type="button" className="btn btn-primary inline-flex h-10 items-center gap-1.5" onClick={() => setOuverte({ type: "vente", demande: d })}
                        disabled={(d.livre?.stock ?? 0) === 0} data-action="vendre-client">
                        <ShoppingCart className="size-4" aria-hidden="true" />{t("actions.sell")}
                      </button>
                    )}
                    {peutAjouterCommerce(d) && (
                      <button type="button" className="btn btn-soft inline-flex h-10 items-center gap-1.5" onClick={() => ajouterCommerce(d)}
                        disabled={ajoutEnCours} aria-label={t("actions.addToCommerceLabel", { name: d.nomLivre })} data-action="ajouter-commerce">
                        {ajoutEnCours && ajout?.id === d.id ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <BookPlus className="size-4" aria-hidden="true" />}
                        {t("actions.addToCommerce")}
                      </button>
                    )}
                    {peutLiberer && (
                      <button type="button" className="btn btn-outline-secondary inline-flex h-10 items-center gap-1.5" onClick={() => setOuverte({ type: "liberation", demande: d })}
                        aria-label={t("actions.releaseLabel", { name: d.nomLivre })} data-action="liberer">
                        <PackageOpen className="size-4" aria-hidden="true" />{t("actions.release")}
                      </button>
                    )}
                    <button type="button" className="btn btn-outline-secondary inline-flex h-10 items-center gap-1.5" onClick={() => setOuverte({ type: "details", demande: d })}
                      aria-label={t("actions.detailsLabel", { name: d.nomLivre })} data-action="details">
                      <Eye className="size-4" aria-hidden="true" />{t("actions.details")}
                    </button>
                    {peutModifier(d) && (
                      <button type="button" className="btn btn-outline-secondary inline-flex size-10 items-center justify-center p-0" onClick={() => setOuverte({ type: "modification", demande: d })}
                        aria-label={t("actions.editLabel", { name: d.nomLivre })} title={t("actions.editLabel", { name: d.nomLivre })} data-action="modifier">
                        <Pencil className="size-4" aria-hidden="true" />
                      </button>
                    )}
                    {peutSupprimer(d) && (
                      <button type="button" className="btn btn-outline-danger inline-flex size-10 items-center justify-center p-0" onClick={() => setOuverte({ type: "suppression", demande: d })}
                        aria-label={t("actions.deleteLabel", { name: d.nomLivre })} title={t("actions.deleteLabel", { name: d.nomLivre })} data-action="supprimer">
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    )}
                    {peutAnnuler && (
                      <button type="button" className="btn btn-outline-danger inline-flex size-10 items-center justify-center p-0" onClick={() => setOuverte({ type: "annulation", demande: d })}
                        aria-label={t("actions.cancelLabel", { name: d.nomLivre })} title={t("actions.cancelLabel", { name: d.nomLivre })} data-action="annuler">
                        <Ban className="size-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
                {ajout?.id === d.id && ajout.erreur && (
                  <p className="m-0 border-t border-red-100 bg-red-50 px-4 py-2 text-sm text-red-800" role="alert" data-erreur-ajout>{t(`errors.${ajout.erreur}`)}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {ouverte?.type === "nouvelle" && (
        <DemandeFormModal enregistrer={creerDemandeClient} onHide={fermer}
          onSuccess={(nom) => { fermer(); notifier({ cle: "created", valeurs: { name: nom } }); }} />
      )}

      {ouverte?.type === "modification" && (
        <DemandeFormModal key={ouverte.demande.id} demande={ouverte.demande} enregistrer={(saisie) => modifierDemandeClient(ouverte.demande.id, saisie)} onHide={fermer}
          onSuccess={(nom) => { fermer(); notifier({ cle: "updated", valeurs: { name: nom } }); }} />
      )}

      {ouverte?.type === "achat" && (
        <AchatDemandeModal key={ouverte.demande.id} demande={ouverte.demande} acheter={acheterDemandeClient} onHide={fermer}
          onSuccess={(r) => {
            fermer();
            notifier({ cle: "bought", valeurs: { name: r.nomLivre } },
              r.quantiteSupplementaire > 0 ? { cle: r.supplementAjoute ? "boughtExtraAdded" : "boughtExtraKept", valeurs: { n: nombre(r.quantiteSupplementaire) } } : undefined);
          }} />
      )}

      {ouverte?.type === "vente" && ouverte.demande.livre && (
        <VenteModal key={ouverte.demande.id} livre={ouverte.demande.livre} vendre={vendreDemandeClient} onHide={fermer}
          quantiteInitiale={Math.max(1, ouverte.demande.quantiteDemandee - ouverte.demande.quantiteVendue)}
          contexte={
            <>
              {ouverte.demande.telephone ? t("sale.client", { phone: "" }) : t("sale.clientUnknown")}
              {ouverte.demande.telephone && <bdi dir="ltr">{ouverte.demande.telephone}</bdi>}
              <span aria-hidden="true"> · </span>
              {t("sale.remaining", { n: nombre(Math.max(0, ouverte.demande.quantiteDemandee - ouverte.demande.quantiteVendue)) })}
            </>
          }
          onSuccess={(r) => {
            fermer();
            notifier({ cle: "sold", valeurs: {} }, { cle: "soldDetail", valeurs: { q: nombre(r.quantite), name: r.nom, total: montant(r.total) } });
          }} />
      )}

      {ouverte?.type === "annulation" && (
        <AnnulerDemandeModal key={ouverte.demande.id} demande={ouverte.demande} annuler={annulerDemandeClient} onHide={fermer}
          onSuccess={(r) => {
            fermer();
            notifier({ cle: "cancelled", valeurs: { name: r.nomLivre } },
              r.exemplairesLiberes > 0 ? { cle: "cancelledFreed", valeurs: { n: nombre(r.exemplairesLiberes) } } : undefined);
          }} />
      )}

      {ouverte?.type === "liberation" && (
        <LibererResteModal key={ouverte.demande.id} demande={ouverte.demande} liberer={libererResteDemandeClient} onHide={fermer}
          onSuccess={(r) => {
            fermer();
            notifier({ cle: "released", valeurs: { name: r.nomLivre } }, { cle: "releasedDetail", valeurs: { n: nombre(r.exemplairesLiberes) } });
          }} />
      )}

      {ouverte?.type === "suppression" && (
        <SupprimerDemandeModal key={ouverte.demande.id} demande={ouverte.demande} supprimer={supprimerDemandeClient} onHide={fermer}
          onSuccess={(r) => { fermer(); notifier({ cle: "deleted", valeurs: { name: r.nomLivre } }); }} />
      )}

      {ouverte?.type === "details" && <DetailsDemandeModal demande={ouverte.demande} onHide={fermer} />}

      {/* Notification de succès */}
      <div className="pointer-events-none fixed bottom-4 end-4 z-[1080] w-[min(24rem,calc(100vw-2rem))]" aria-live="polite">
        {notification && (
          <Toast key={notification.id} show onClose={() => setNotification(null)} delay={5000} autohide
            className="pointer-events-auto w-full overflow-hidden border-[#cfe3d6] bg-[#eef6f1] shadow-lg">
            <div className="flex items-start gap-3 p-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#1b5e3b] text-white">
                <Check className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="m-0 text-sm font-semibold text-page-fg">{t(`toast.${notification.titre.cle}`, notification.titre.valeurs)}</p>
                {notification.detail && <p className="m-0 mt-0.5 text-xs text-page-muted">{t(`toast.${notification.detail.cle}`, notification.detail.valeurs)}</p>}
              </div>
              <button type="button" onClick={() => setNotification(null)} aria-label={tc("close")}
                className="-me-1 -mt-1 rounded-md p-1 text-page-muted transition-colors hover:bg-black/5 hover:text-page-fg">
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </Toast>
        )}
      </div>
    </section>
  );
}
