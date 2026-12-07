"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import { ClipboardList } from "lucide-react";
import type { DemandeClient } from "@/lib/livres/demandes-types";
import { StatutDemandeBadge, useFormats } from "./statut-demande";

/** Une ligne « libellé : valeur » des détails. */
function Ligne({ libelle, children, attribut }: { libelle: string; children: ReactNode; attribut?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5" data-detail={attribut}>
      <dt className="text-page-muted">{libelle}</dt>
      <dd className="m-0 text-end font-medium text-page-fg">{children}</dd>
    </div>
  );
}

function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="m-0 mb-1 text-xs font-semibold uppercase tracking-wide text-page-subtle">{titre}</h3>
      {children}
    </section>
  );
}

/** Détails d'une demande : la demande, l'achat, et les ventes au client (bénéfice réel). */
export function DetailsDemandeModal({ demande, onHide }: { demande: DemandeClient; onHide: () => void }) {
  const t = useTranslations("clientOrders");
  const tc = useTranslations("common");
  const { nombre, montant, dateHeure } = useFormats();
  const { achat } = demande;
  const vide = t("details.notSet");
  const reste = Math.max(0, demande.quantiteDemandee - demande.quantiteVendue);
  // Bénéfice réalisé : prix de vente réels - prix d'achat réel, sur les exemplaires vendus
  const benefice = achat ? demande.montantVendu - demande.quantiteVendue * achat.prixAchat : 0;

  return (
    <Modal show onHide={onHide} centered dialogClassName="sm:max-w-[30rem]" aria-labelledby="details-titre">
      <Modal.Header closeButton closeLabel={tc("close")} className="px-4 py-3">
        <Modal.Title id="details-titre" className="flex min-w-0 items-center gap-2.5 text-base font-semibold">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#e8f5ee] text-[#22804f]">
            <ClipboardList className="size-4" aria-hidden="true" />
          </span>
          {t("details.title")}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body className="space-y-4 px-4 py-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="m-0 min-w-0 text-base font-semibold text-page-fg"><bdi>{demande.nomLivre}</bdi></p>
          <StatutDemandeBadge statut={demande.statut} />
        </div>
        {demande.dateAnnulation && <p className="m-0 text-xs text-red-800">{t("details.cancelledOn", { date: dateHeure(demande.dateAnnulation) })}</p>}
        {demande.dateCloture && <p className="m-0 text-xs text-page-muted" data-detail-cloture>{t("details.closedOn", { date: dateHeure(demande.dateCloture) })}</p>}

        <Section titre={t("details.request")}>
          <dl className="m-0 divide-y divide-card-border">
            <Ligne libelle={t("details.phone")} attribut="telephone">{demande.telephone ? <bdi dir="ltr">{demande.telephone}</bdi> : vide}</Ligne>
            <Ligne libelle={t("details.requested")} attribut="demandee">{nombre(demande.quantiteDemandee)}</Ligne>
            <Ligne libelle={t("details.agreedPrice")}>{demande.prixConvenu !== null ? montant(demande.prixConvenu) : vide}</Ligne>
            <Ligne libelle={t("details.requestDate")}>{dateHeure(demande.dateDemande)}</Ligne>
          </dl>
        </Section>

        <Section titre={t("details.purchase")}>
          {achat ? (
            <dl className="m-0 divide-y divide-card-border">
              <Ligne libelle={t("details.bought")} attribut="achetee">{nombre(achat.quantiteAchetee)}</Ligne>
              <Ligne libelle={t("details.reserved")} attribut="reservee">{nombre(achat.quantiteReservee)}</Ligne>
              {achat.quantiteSupplementaire > 0 && (
                <Ligne libelle={t("details.extra")} attribut="supplement">
                  {achat.supplementAjoute ? t("details.extraAdded", { n: nombre(achat.quantiteSupplementaire) }) : t("details.extraKept", { n: nombre(achat.quantiteSupplementaire) })}
                </Ligne>
              )}
              <Ligne libelle={t("details.purchasePrice")}>{montant(achat.prixAchat)}</Ligne>
              <Ligne libelle={t("details.purchaseTotal")} attribut="cout">{montant(achat.prixAchat * achat.quantiteAchetee)}</Ligne>
              <Ligne libelle={t("details.seller")}>{achat.vendeur ? <bdi>{achat.vendeur}</bdi> : vide}</Ligne>
              <Ligne libelle={t("details.purchaseDate")}>{dateHeure(achat.dateAchat)}</Ligne>
              {demande.liberation && <Ligne libelle={t("details.released")} attribut="libere">{nombre(demande.liberation.quantite)}</Ligne>}
            </dl>
          ) : <p className="m-0 py-1.5 text-page-muted">{t("details.notBought")}</p>}
        </Section>

        <Section titre={t("details.sales")}>
          {demande.quantiteVendue > 0 ? (
            <dl className="m-0 divide-y divide-card-border">
              <Ligne libelle={t("details.sold")} attribut="vendue">{nombre(demande.quantiteVendue)}</Ligne>
              <Ligne libelle={t("details.remaining")} attribut="reste">{nombre(reste)}</Ligne>
              <Ligne libelle={t("details.revenue")} attribut="montant">{montant(demande.montantVendu)}</Ligne>
              {achat && <Ligne libelle={t("details.profit")} attribut="benefice">{montant(benefice)}</Ligne>}
              {demande.derniereVente && <Ligne libelle={t("details.lastSale")}>{dateHeure(demande.derniereVente)}</Ligne>}
            </dl>
          ) : <p className="m-0 py-1.5 text-page-muted">{t("details.noSales")}</p>}
        </Section>
      </Modal.Body>
    </Modal>
  );
}
