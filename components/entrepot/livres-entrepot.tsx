"use client";

import { useState, type ReactNode } from "react";
import { useFormatter, useTranslations, useLocale } from "next-intl";
import Toast from "react-bootstrap/Toast";
import { BookOpen, Check, Plus, X } from "lucide-react";
import {
  ajusterQuantiteEntrepot,
  creerLivreEntrepot,
  modifierLivreEntrepot,
  supprimerLivreEntrepot,
  vendreLivreEntrepot,
  vendrePlusieursLivresEntrepot,
} from "@/app/entrepot/actions";
import type { Livre, TypeLivre } from "@/lib/livres/types";
import { PageHeader } from "@/components/ui/page-header";
import { ConfirmDeleteModal } from "@/components/livres/confirm-delete-modal";
import { LivreCard } from "@/components/livres/livre-card";
import { LivreFormModal } from "@/components/livres/livre-form-modal";
import { QuantiteModal } from "@/components/livres/quantite-modal";
import { VenteModal } from "@/components/livres/vente-modal";
import { BoutonVenteMultiple } from "./vente-multiple-modal";
import { formaterMontant } from "@/lib/format/montant";

type Formulaire = { mode: "ajout" } | { mode: "modification"; livre: Livre };
type Message = { titre: string; detail?: string };

type Props = {
  titre: string;
  description: string;
  /** Livres affichés (après filtres et recherche) */
  livres: Livre[];
  /** Tous les livres de l'entrepôt (vente de plusieurs livres) */
  tousLesLivres: Livre[];
  /** Type présélectionné à l'ajout (filtre actif) */
  typeParDefaut?: TypeLivre;
  /** Barre de filtres (type, stock, recherche) */
  children?: ReactNode;
  messageVide: string;
};

/**
 * Livres de l'Entrepôt : mêmes cartes et fenêtres que « Mes livres » (Vendre,
 * Quantité, Modifier, Supprimer), branchées sur les actions de l'entrepôt.
 * Pas d'ajout multiple, pas d'achats, pas de propriété (Mes livres / commerce).
 */
export function LivresEntrepot({ titre, description, livres, tousLesLivres, typeParDefaut, children, messageVide }: Props) {
  const t = useTranslations();
  const format = useFormatter();
  const locale = useLocale();
  const [formulaire, setFormulaire] = useState<Formulaire | null>(null);
  const [ouvertures, setOuvertures] = useState(0); // remonte la modale à chaque ouverture (état vierge)
  const [aSupprimer, setASupprimer] = useState<Livre | null>(null);
  const [aAjuster, setAAjuster] = useState<Livre | null>(null);
  const [aVendre, setAVendre] = useState<Livre | null>(null);
  const [message, setMessage] = useState<(Message & { id: number }) | null>(null);

  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);
  const notifier = (m: Message) => setMessage({ ...m, id: Date.now() });
  const ouvrir = (f: Formulaire) => { setFormulaire(f); setOuvertures((n) => n + 1); };

  return (
    <section className="space-y-6" data-espace="entrepot">
      <PageHeader titre={titre} description={description}
        actions={
          <>
            <BoutonVenteMultiple livres={tousLesLivres} vendre={vendrePlusieursLivresEntrepot} />
            <button type="button" className="btn btn-outline-secondary inline-flex h-10 shrink-0 items-center gap-2 px-3 sm:px-4"
              onClick={() => ouvrir({ mode: "ajout" })} title={t("librairie.addBook")} data-ajouter-livre>
              <Plus className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">{t("librairie.addBook")}</span>
              <span className="sr-only sm:hidden">{t("librairie.addBook")}</span>
            </button>
          </>
        } />

      {children}

      {livres.length === 0 ? (
        <div className="card">
          <div className="card-body flex flex-col items-center gap-2 py-14 text-center" data-livres-vide>
            <BookOpen className="size-10 text-page-subtle" aria-hidden="true" />
            <p className="m-0 text-sm text-page-muted">{messageVide}</p>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" data-livres-entrepot>
          {livres.map((livre) => (
            <LivreCard key={livre.id} livre={livre} onEdit={(l) => ouvrir({ mode: "modification", livre: l })}
              onDelete={setASupprimer} onAdjust={setAAjuster} onSell={setAVendre} />
          ))}
        </div>
      )}

      {formulaire && (
        <LivreFormModal key={ouvertures} show
          livre={formulaire.mode === "modification" ? formulaire.livre : undefined}
          typeParDefaut={typeParDefaut}
          action={formulaire.mode === "modification" ? modifierLivreEntrepot.bind(null, formulaire.livre.id) : creerLivreEntrepot}
          onHide={() => setFormulaire(null)}
          onSuccess={(nom) => {
            notifier({ titre: t(formulaire.mode === "ajout" ? "librairie.toast.created" : "librairie.toast.updated", { name: nom }) });
            setFormulaire(null);
          }} />
      )}

      {aAjuster && (
        <QuantiteModal key={aAjuster.id} livre={aAjuster} ajuster={ajusterQuantiteEntrepot} onHide={() => setAAjuster(null)}
          onSuccess={(r, ecart) => {
            setAAjuster(null);
            if (!r.modifiee) { notifier({ titre: t("librairie.toast.quantityUnchanged", { name: r.nom }) }); return; }
            notifier({
              titre: t("librairie.toast.quantity", { name: r.nom, delta: `${ecart > 0 ? "+" : "−"}${nombre(Math.abs(ecart))}` }),
              detail: `${t("librairie.toast.quantityNow", { quantity: nombre(r.quantite) })} · ${t(ecart > 0 ? "entrepot.books.entryRecorded" : "entrepot.books.correctionRecorded")}`,
            });
          }} />
      )}

      {aVendre && (
        <VenteModal key={aVendre.id} livre={aVendre} vendre={vendreLivreEntrepot} onHide={() => setAVendre(null)}
          onSuccess={(r) => {
            setAVendre(null);
            notifier({
              titre: t("librairie.toast.sold", { count: r.quantite, n: nombre(r.quantite), name: r.nom }),
              detail: t("librairie.toast.soldDetail", { price: montant(r.prixUnitaire), total: montant(r.total) }),
            });
          }} />
      )}

      <ConfirmDeleteModal livre={aSupprimer} supprimer={supprimerLivreEntrepot} onHide={() => setASupprimer(null)}
        onDeleted={(nom) => { setASupprimer(null); notifier({ titre: t("librairie.toast.deleted", { name: nom }) }); }} />

      {/* Notification de succès (toast Bootstrap) */}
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
