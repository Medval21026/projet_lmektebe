"use client";

import { useState } from "react";
import { useFormatter, useTranslations, useLocale } from "next-intl";
import Toast from "react-bootstrap/Toast";
import { BookOpen, Check, Plus, ShoppingBag, X } from "lucide-react";
import {
  ajusterQuantiteAutres,
  dernierMouvementAutres,
  creerLivreAutres,
  modifierLivreAutres,
  supprimerLivreAutres,
  vendreGroupeAutres,
  vendreLivreAutres,
} from "@/app/bibliotheques/actions";
import { VenteGroupeAutresModal } from "./vente-groupe-autres-modal";
import { partagerMontant } from "@/lib/livres/autres-types";
import type { Livre } from "@/lib/livres/types";
import type { SeuilsStock } from "@/lib/livres/seuils-types";
import { ConfirmDeleteModal } from "@/components/livres/confirm-delete-modal";
import { LivreCard } from "@/components/livres/livre-card";
import { LivreFormModal } from "@/components/livres/livre-form-modal";
import { QuantiteModal } from "@/components/livres/quantite-modal";
import { VenteModal } from "@/components/livres/vente-modal";
import { formaterMontant } from "@/lib/format/montant";

type Formulaire = { mode: "ajout" } | { mode: "modification"; livre: Livre };
type Message = { titre: string; detail?: string };

/**
 * Livres d'UNE bibliothèque des autres : mêmes cartes et actions que « Mes livres »
 * (Vendre, Quantité, Modifier, Supprimer), mais les ventes appliquent la commission
 * de cette bibliothèque (taux figé sur chaque vente) et les ajouts de quantité
 * sont des dépôts de la bibliothèque.
 */
type Props = {
  bibliothequeId: number;
  commission: number;
  /** Livres affichés (après filtres et recherche) */
  livres: Livre[];
  /** Tous les livres de la bibliothèque (compteur, vente par groupe) */
  tousLesLivres: Livre[];
  /** Filtres (type, stock, recherche), comme dans « Mes livres » */
  filtres?: React.ReactNode;
  messageVide: string;
  /** Seuils de stock propres à CETTE bibliothèque : badges des cartes */
  seuils: SeuilsStock;
};

export function LivresBibliotheque({ bibliothequeId, commission, livres, tousLesLivres, filtres, messageVide, seuils }: Props) {
  const t = useTranslations();
  const ta = useTranslations("autres");
  const format = useFormatter();
  const locale = useLocale();
  const [formulaire, setFormulaire] = useState<Formulaire | null>(null);
  const [ouvertures, setOuvertures] = useState(0);
  const [aSupprimer, setASupprimer] = useState<Livre | null>(null);
  const [aAjuster, setAAjuster] = useState<Livre | null>(null);
  const [aVendre, setAVendre] = useState<Livre | null>(null);
  const [message, setMessage] = useState<(Message & { id: number }) | null>(null);
  const [venteGroupe, setVenteGroupe] = useState(0);

  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);
  const pourcentage = `${format.number(commission, { maximumFractionDigits: 2, numberingSystem: "latn" })} %`;
  const notifier = (m: Message) => setMessage({ ...m, id: Date.now() });
  const ouvrir = (f: Formulaire) => { setFormulaire(f); setOuvertures((n) => n + 1); };

  return (
    <section className="space-y-4" aria-labelledby="livres-bibliotheque-titre">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="livres-bibliotheque-titre" className="m-0 text-xl font-bold text-page-fg">{ta("booksTitle", { n: tousLesLivres.length, formatted: nombre(tousLesLivres.length) })}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary inline-flex h-10 items-center gap-2" onClick={() => setVenteGroupe(Date.now())}
            disabled={tousLesLivres.length === 0} data-ouvrir-vente-groupe-autres>
            <ShoppingBag className="size-4" aria-hidden="true" />{ta("groupSale.button")}
          </button>
          <button type="button" className="btn btn-outline-secondary inline-flex h-10 items-center gap-2" onClick={() => ouvrir({ mode: "ajout" })} data-ajouter-livre-bibliotheque>
            <Plus className="size-4" aria-hidden="true" />{ta("addBook")}
          </button>
        </div>
      </div>

      {filtres}

      {livres.length === 0 ? (
        <div className="card">
          <div className="card-body flex flex-col items-center gap-2 py-12 text-center" data-livres-vide>
            <BookOpen className="size-10 text-page-subtle" aria-hidden="true" />
            <p className="m-0 text-sm text-page-muted">{messageVide}</p>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" data-livres-bibliotheque>
          {livres.map((livre) => (
            <LivreCard key={livre.id} livre={livre} seuils={seuils} onEdit={(l) => ouvrir({ mode: "modification", livre: l })}
              onDelete={setASupprimer} onAdjust={setAAjuster} onSell={setAVendre} />
          ))}
        </div>
      )}

      {formulaire && (
        <LivreFormModal key={ouvertures} show avecDepot
          livre={formulaire.mode === "modification" ? formulaire.livre : undefined}
          action={formulaire.mode === "modification" ? modifierLivreAutres.bind(null, bibliothequeId, formulaire.livre.id) : creerLivreAutres.bind(null, bibliothequeId)}
          onHide={() => setFormulaire(null)}
          onSuccess={(nom) => {
            notifier({ titre: t(formulaire.mode === "ajout" ? "librairie.toast.created" : "librairie.toast.updated", { name: nom }) });
            setFormulaire(null);
          }} />
      )}

      {aAjuster && (
        <QuantiteModal key={aAjuster.id} livre={aAjuster} ajuster={ajusterQuantiteAutres} dernierMouvement={dernierMouvementAutres} onHide={() => setAAjuster(null)}
          onSuccess={(r, ecart) => {
            setAAjuster(null);
            if (!r.modifiee) { notifier({ titre: t("librairie.toast.quantityUnchanged", { name: r.nom }) }); return; }
            notifier({
              titre: t("librairie.toast.quantity", { name: r.nom, delta: `${ecart > 0 ? "+" : "−"}${nombre(Math.abs(ecart))}` }),
              detail: `${t("librairie.toast.quantityNow", { quantity: nombre(r.quantite) })}${ecart > 0 ? ` · ${ta("depositRecorded")}` : ""}`,
            });
          }} />
      )}

      {aVendre && (
        <VenteModal key={aVendre.id} livre={aVendre} vendre={vendreLivreAutres} onHide={() => setAVendre(null)}
          contexte={
            <span data-info-commission>
              {(() => { const p = partagerMontant(aVendre.prixVente, commission); return ta("sale.commissionInfo", { rate: pourcentage, price: montant(aVendre.prixVente), commission: montant(p.commission), library: montant(p.bibliotheque) }); })()}
            </span>
          }
          onSuccess={(r) => {
            setAVendre(null);
            notifier({
              titre: t("librairie.toast.sold", { count: r.quantite, n: nombre(r.quantite), name: r.nom }),
              detail: r.commission
                ? ta("sale.soldDetail", { total: montant(r.total), rate: `${format.number(r.commission.taux, { maximumFractionDigits: 2, numberingSystem: "latn" })} %`, commission: montant(r.commission.montant), library: montant(r.commission.bibliotheque) })
                : t("librairie.toast.soldDetail", { price: montant(r.prixUnitaire), total: montant(r.total) }),
            });
          }} />
      )}

      {venteGroupe > 0 && (
        <VenteGroupeAutresModal key={venteGroupe} livres={tousLesLivres} commission={commission}
          vendre={vendreGroupeAutres.bind(null, bibliothequeId)} onHide={() => setVenteGroupe(0)} />
      )}

      <ConfirmDeleteModal livre={aSupprimer} supprimer={supprimerLivreAutres} onHide={() => setASupprimer(null)}
        onDeleted={(nom) => { setASupprimer(null); notifier({ titre: t("librairie.toast.deleted", { name: nom }) }); }} />

      <div className="pointer-events-none fixed bottom-4 end-4 z-[1100] w-[min(24rem,calc(100vw-2rem))]" aria-live="polite">
        {message && (
          <Toast key={message.id} show onClose={() => setMessage(null)} delay={5000} autohide
            className="pointer-events-auto w-full overflow-hidden border-[#cfe3d6] bg-[#eef6f1] shadow-lg" data-notification>
            <div className="flex items-start gap-3 p-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#1b5e3b] text-white"><Check className="size-4" aria-hidden="true" /></span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="m-0 text-sm font-semibold text-page-fg">{message.titre}</p>
                {message.detail && <p className="m-0 mt-0.5 text-xs text-page-muted">{message.detail}</p>}
              </div>
              <button type="button" onClick={() => setMessage(null)} aria-label={t("common.close")}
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
