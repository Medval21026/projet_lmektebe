"use client";

import { useState, type ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import Toast from "react-bootstrap/Toast";
import { BookOpen, CircleCheck, Plus } from "lucide-react";
import {
  ajusterQuantiteLibrairie,
  creerCategorieLibrairie,
  creerLivreLibrairie,
  modifierLivreLibrairie,
  supprimerLivreLibrairie,
} from "@/app/librairie/actions";
import type { Categorie, Livre } from "@/lib/livres/types";
import { ConfirmDeleteModal } from "./confirm-delete-modal";
import { LivreCard } from "./livre-card";
import { LivreFormModal } from "./livre-form-modal";
import { QuantiteModal } from "./quantite-modal";

type Formulaire = { mode: "ajout" } | { mode: "modification"; livre: Livre };
/** Message stocké par clé : traduit à l'affichage, donc suit un changement de langue. */
type Notification = {
  id: number;
  cle: "created" | "updated" | "deleted" | "quantity" | "quantityUnchanged";
  nom: string;
  quantite?: number;
};

type LivresManagerProps = {
  /** Titre (et retour) de la page, à côté du bouton « Ajouter un livre » */
  entete: ReactNode;
  /** Contenu entre l'en-tête et les livres (statistiques, filtres, catégories…) */
  children?: ReactNode;
  categories: Categorie[];
  /** Catégorie présélectionnée à l'ajout (page d'une catégorie) */
  categorieParDefaut?: number;
  /** Livres à afficher en cartes ; absent = pas de grille (page des catégories) */
  livres?: Livre[];
  /** Message si `livres` est vide */
  messageVide?: string;
};

/**
 * Gestion des livres de « Ma librairie » : bouton d'ajout, cartes et modales
 * (ajout / modification, suppression, quantité) + notifications.
 */
export function LivresManager({ entete, children, categories, categorieParDefaut, livres, messageVide }: LivresManagerProps) {
  const t = useTranslations();
  const format = useFormatter();
  const [formulaire, setFormulaire] = useState<Formulaire | null>(null);
  const [ouvertures, setOuvertures] = useState(0); // remonte la modale à chaque ouverture (état vierge)
  const [aSupprimer, setASupprimer] = useState<Livre | null>(null);
  const [aAjuster, setAAjuster] = useState<Livre | null>(null);
  const [notification, setNotification] = useState<Notification | null>(null);

  const ouvrir = (f: Formulaire) => { setFormulaire(f); setOuvertures((n) => n + 1); };
  const notifier = (cle: Notification["cle"], nom: string, quantite?: number) => setNotification({ id: Date.now(), cle, nom, quantite });
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">{entete}</div>
        <button type="button" className="btn btn-primary inline-flex shrink-0 items-center gap-2 self-start"
          onClick={() => ouvrir({ mode: "ajout" })}>
          <Plus className="size-4" aria-hidden="true" />
          {t("librairie.addBook")}
        </button>
      </div>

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
            <LivreCard key={livre.id} livre={livre}
              onEdit={(l) => ouvrir({ mode: "modification", livre: l })}
              onDelete={setASupprimer}
              onAdjust={setAAjuster} />
          ))}
        </div>
      ))}

      {formulaire && (
        <LivreFormModal
          key={ouvertures}
          show
          livre={formulaire.mode === "modification" ? formulaire.livre : undefined}
          categorieParDefaut={categorieParDefaut}
          categories={categories}
          creerCategorie={creerCategorieLibrairie}
          action={formulaire.mode === "modification" ? modifierLivreLibrairie.bind(null, formulaire.livre.id) : creerLivreLibrairie}
          onHide={() => setFormulaire(null)}
          onSuccess={(nom) => {
            notifier(formulaire.mode === "ajout" ? "created" : "updated", nom);
            setFormulaire(null);
          }}
        />
      )}

      {aAjuster && (
        <QuantiteModal
          key={aAjuster.id}
          livre={aAjuster}
          ajuster={ajusterQuantiteLibrairie}
          onHide={() => setAAjuster(null)}
          onSuccess={(r) => {
            setAAjuster(null);
            notifier(r.modifiee ? "quantity" : "quantityUnchanged", r.nom, r.quantite);
          }}
        />
      )}

      <ConfirmDeleteModal
        livre={aSupprimer}
        supprimer={supprimerLivreLibrairie}
        onHide={() => setASupprimer(null)}
        onDeleted={(nom) => { setASupprimer(null); notifier("deleted", nom); }}
      />

      {/* Notification (toast Bootstrap) */}
      <div className="pointer-events-none fixed bottom-4 end-4 z-[1100] w-[min(22rem,calc(100vw-2rem))]" aria-live="polite">
        {notification && (
          <Toast key={notification.id} show onClose={() => setNotification(null)} delay={4000} autohide
            className="pointer-events-auto w-full">
            <Toast.Header closeLabel={t("common.close")}>
              <CircleCheck className="me-2 size-4 text-[#22804f]" aria-hidden="true" />
              <strong className="me-auto">{t("librairie.toast.title")}</strong>
            </Toast.Header>
            <Toast.Body>{t(`librairie.toast.${notification.cle}`, { name: notification.nom, quantity: nombre(notification.quantite ?? 0) })}</Toast.Body>
          </Toast>
        )}
      </div>
    </section>
  );
}
