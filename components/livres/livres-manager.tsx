"use client";

import { useState, type ReactNode } from "react";
import { useFormatter, useTranslations, useLocale } from "next-intl";
import Toast from "react-bootstrap/Toast";
import { BookOpen, Check, ListPlus, Plus, X } from "lucide-react";
import {
  ajusterQuantiteLibrairie,
  dernierMouvementLibrairie,
  creerLivreLibrairie,
  enregistrerPlusieursLivresLibrairie,
  modifierLivreLibrairie,
  supprimerLivreLibrairie,
  vendreLivreLibrairie,
} from "@/app/librairie/actions";
import type { Livre, ProprieteLivre, TypeLivre } from "@/lib/livres/types";
import type { SeuilsStock } from "@/lib/livres/seuils-types";
import { enregistrerPdfVenteGroupe, vendreParGroupe } from "@/app/librairie/paiements/actions";
import { PageHeader } from "@/components/ui/page-header";
import { AchatMultipleModal } from "./achat-multiple/achat-multiple-modal";
import { BoutonVenteGroupe } from "./vente-groupe/bouton-vente-groupe";
import { ConfirmDeleteModal } from "./confirm-delete-modal";
import { LivreCard } from "./livre-card";
import { LivreFormModal } from "./livre-form-modal";
import { QuantiteModal } from "./quantite-modal";
import { VenteModal } from "./vente-modal";
import { formaterMontant } from "@/lib/format/montant";

type Formulaire = { mode: "ajout" } | { mode: "modification"; livre: Livre };
/** Message stocké par clé : traduit à l'affichage, donc suit un changement de langue. */
type CleToast = "created" | "updated" | "deleted" | "quantity" | "quantityUnchanged" | "quantityNow" | "sold" | "soldDetail";
type Message = { cle: CleToast; valeurs: Record<string, string | number> };
type Notification = { id: number; titre: Message; detail?: Message };

type LivresManagerProps = {
  /** Onglets des sections, avec à côté le petit bouton « Ajouter un livre » */
  onglets?: ReactNode;
  /** Contenu entre l'en-tête et les livres (statistiques, filtre par type…) */
  children?: ReactNode;
  /** Type présélectionné à l'ajout (filtre actif) */
  typeParDefaut?: TypeLivre;
  /** Propriété présélectionnée à l'ajout (section active : Mes livres / Les livres de commerce) */
  proprieteParDefaut?: ProprieteLivre;
  /** Livres à afficher en cartes */
  livres?: Livre[];
  /** Message si `livres` est vide */
  messageVide?: string;
  /** Tous les livres de Ma librairie (ajout de plusieurs livres : un nom connu désigne ce livre) */
  tousLesLivres?: Livre[];
  /** Seuils de stock propres à Ma librairie : badges des cartes */
  seuils: SeuilsStock;
  /** En-tête de page (identité visuelle) : titre et description */
  titre?: string;
  description?: string;
};

/**
 * Gestion des livres de « Ma librairie » : bouton d'ajout, cartes et modales
 * (ajout / modification, suppression, quantité) + notifications.
 */
export function LivresManager({ onglets, children, typeParDefaut, proprieteParDefaut, livres, messageVide, tousLesLivres, seuils, titre, description }: LivresManagerProps) {
  const t = useTranslations();
  const format = useFormatter();
  const locale = useLocale();
  const [formulaire, setFormulaire] = useState<Formulaire | null>(null);
  const [ouvertures, setOuvertures] = useState(0); // remonte la modale à chaque ouverture (état vierge)
  const [aSupprimer, setASupprimer] = useState<Livre | null>(null);
  const [aAjuster, setAAjuster] = useState<Livre | null>(null);
  const [aVendre, setAVendre] = useState<Livre | null>(null);
  const [notification, setNotification] = useState<Notification | null>(null);
  const [ajoutMultiple, setAjoutMultiple] = useState(0); // 0 : fermé ; sinon clé (modale vierge à chaque ouverture)

  const ouvrir = (f: Formulaire) => { setFormulaire(f); setOuvertures((n) => n + 1); };
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);
  const notifier = (titre: Message, detail?: Message) => setNotification({ id: Date.now(), titre, detail });
  const simple = (cle: CleToast, nom: string) => notifier({ cle, valeurs: { name: nom } });

  return (
    <section className="space-y-6">
      {/* En-tête de page : titre, description et actions (vente par groupe, ajout multiple, ajout) */}
      <PageHeader titre={titre} description={description}
        actions={
          <>
            {tousLesLivres && (
              <div className="flex items-center">
                <BoutonVenteGroupe compact
                  livres={tousLesLivres.map((l) => ({ id: l.id, nom: l.nom, prixVente: l.prixVente, stock: l.stock, type: l.type, edition: l.edition, imageUrl: l.imageUrl }))}
                  vendre={vendreParGroupe}
                  enregistrerPdf={enregistrerPdfVenteGroupe} />
              </div>
            )}
            {tousLesLivres && (
              <button type="button" className="btn btn-outline-secondary inline-flex h-10 shrink-0 items-center gap-2 px-3 sm:px-4"
                onClick={() => setAjoutMultiple(Date.now())} title={t("multiAdd.button")} data-ajout-multiple>
                <ListPlus className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">{t("multiAdd.button")}</span>
                <span className="sr-only sm:hidden">{t("multiAdd.button")}</span>
              </button>
            )}
            <button type="button" className="btn btn-primary inline-flex h-10 shrink-0 items-center gap-2 px-3 sm:px-4"
              onClick={() => ouvrir({ mode: "ajout" })} title={t("librairie.addBook")} data-ajouter-livre>
              <Plus className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">{t("librairie.addBook")}</span>
              <span className="sr-only sm:hidden">{t("librairie.addBook")}</span>
            </button>
          </>
        } />

      {onglets && <div className="flex items-center gap-2 border-b border-card-border">{onglets}</div>}

      {children}

      {livres && (livres.length === 0 ? (
        <div className="card">
          <div className="card-body flex flex-col items-center gap-2 py-14 text-center">
            <BookOpen className="size-10 text-page-subtle" aria-hidden="true" />
            <p className="m-0 text-sm text-page-muted">{messageVide}</p>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {livres.map((livre) => (
            <LivreCard key={livre.id} livre={livre} seuils={seuils}
              onEdit={(l) => ouvrir({ mode: "modification", livre: l })}
              onDelete={setASupprimer}
              onAdjust={setAAjuster}
              onSell={setAVendre} />
          ))}
        </div>
      ))}

      {ajoutMultiple > 0 && tousLesLivres && (
        <AchatMultipleModal key={ajoutMultiple} livres={tousLesLivres} enregistrer={enregistrerPlusieursLivresLibrairie} onHide={() => setAjoutMultiple(0)} />
      )}

      {formulaire && (
        <LivreFormModal
          key={ouvertures}
          show
          livre={formulaire.mode === "modification" ? formulaire.livre : undefined}
          typeParDefaut={typeParDefaut}
          avecPropriete
          proprieteParDefaut={proprieteParDefaut}
          action={formulaire.mode === "modification" ? modifierLivreLibrairie.bind(null, formulaire.livre.id) : creerLivreLibrairie}
          onHide={() => setFormulaire(null)}
          onSuccess={(nom) => {
            simple(formulaire.mode === "ajout" ? "created" : "updated", nom);
            setFormulaire(null);
          }}
        />
      )}

      {aAjuster && (
        <QuantiteModal
          key={aAjuster.id}
          livre={aAjuster}
          ajuster={ajusterQuantiteLibrairie}
          dernierMouvement={dernierMouvementLibrairie}
          onHide={() => setAAjuster(null)}
          onSuccess={(r, ecart) => {
            setAAjuster(null);
            if (!r.modifiee) { simple("quantityUnchanged", r.nom); return; }
            notifier(
              { cle: "quantity", valeurs: { name: r.nom, delta: `${ecart > 0 ? "+" : "−"}${nombre(Math.abs(ecart))}` } },
              { cle: "quantityNow", valeurs: { quantity: nombre(r.quantite) } },
            );
          }}
        />
      )}

      {aVendre && (
        <VenteModal
          key={aVendre.id}
          livre={aVendre}
          vendre={vendreLivreLibrairie}
          onHide={() => setAVendre(null)}
          onSuccess={(r) => {
            setAVendre(null);
            notifier(
              { cle: "sold", valeurs: { count: r.quantite, n: nombre(r.quantite), name: r.nom } },
              { cle: "soldDetail", valeurs: { price: montant(r.prixUnitaire), total: montant(r.total) } },
            );
          }}
        />
      )}

      <ConfirmDeleteModal
        livre={aSupprimer}
        supprimer={supprimerLivreLibrairie}
        onHide={() => setASupprimer(null)}
        onDeleted={(nom) => { setASupprimer(null); simple("deleted", nom); }}
      />

      {/* Notification de succès (toast Bootstrap) */}
      <div className="pointer-events-none fixed bottom-4 end-4 z-[1100] w-[min(24rem,calc(100vw-2rem))]" aria-live="polite">
        {notification && (
          <Toast key={notification.id} show onClose={() => setNotification(null)} delay={5000} autohide
            className="pointer-events-auto w-full overflow-hidden border-[#cfe3d6] bg-[#eef6f1] shadow-lg">
            <div className="flex items-start gap-3 p-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#1b5e3b] text-white">
                <Check className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="m-0 text-sm font-semibold text-page-fg">{t(`librairie.toast.${notification.titre.cle}`, notification.titre.valeurs)}</p>
                {notification.detail && (
                  <p className="m-0 mt-0.5 text-xs text-page-muted">{t(`librairie.toast.${notification.detail.cle}`, notification.detail.valeurs)}</p>
                )}
              </div>
              <button type="button" onClick={() => setNotification(null)} aria-label={t("common.close")}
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
