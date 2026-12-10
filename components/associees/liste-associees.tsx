"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { CalendarDays, ChevronRight, Handshake, Pencil, Phone, Plus } from "lucide-react";
import { creerBibliothequeAssociee, modifierBibliothequeAssociee } from "@/app/bibliotheques-associees/actions";
import type { BibliothequeAssociee } from "@/lib/livres/associees-types";
import { LogoBibliotheque } from "@/components/autres/bibliotheques-liste";
import { PageHeader } from "@/components/ui/page-header";
import { EtatVide } from "@/components/ui/etat-vide";
import { ChampRecherche } from "@/components/livres/champ-recherche";
import { FicheAssocieeModal } from "./fiche-modal";

/** Date AAAA-MM-JJ affichée sans décalage de fuseau. */
export function useDateCourte() {
  const format = useFormatter();
  return (jour: string) => format.dateTime(new Date(`${jour}T12:00:00Z`), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC", numberingSystem: "latn" });
}

type Props = {
  /** Bibliothèques affichées (après la recherche) */
  bibliotheques: BibliothequeAssociee[];
  /** Nombre total de bibliothèques (sans recherche) */
  total: number;
  /** Recherche actuelle (?q=), nom ou téléphone */
  recherche: string;
};

/** Liste des bibliothèques associées : recherche, une carte par bibliothèque (fiche + taille du catalogue). */
export function ListeAssociees({ bibliotheques, total, recherche }: Props) {
  const t = useTranslations("associees");
  const tn = useTranslations("nav");
  const tp = useTranslations("pages");
  const format = useFormatter();
  const router = useRouter();
  const dateCourte = useDateCourte();
  const [ajout, setAjout] = useState(0);
  const [edition, setEdition] = useState<{ cle: number; bibliotheque: BibliothequeAssociee } | null>(null);
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const pourcentage = (n: number) => `${format.number(n, { maximumFractionDigits: 2, numberingSystem: "latn" })}%`;

  return (
    <section className="space-y-6" data-espace="associees">
      <PageHeader titre={tn("associatedLibraries")} description={tp("associatedLibraries")}
        actions={
          <button type="button" className="btn btn-primary inline-flex h-10 items-center gap-2 px-3 sm:px-4" onClick={() => setAjout(Date.now())} data-ajouter-associee>
            <Plus className="size-4" aria-hidden="true" />{t("addLibrary")}
          </button>
        } />

      {total > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="card w-full p-2.5 sm:w-80 [&_form]:w-full! [&_form]:ms-0!" data-barre-recherche>
            <ChampRecherche valeurInitiale={recherche} chemin="/bibliotheques-associees"
              libelle={t("searchLabel")} placeholder={t("searchPlaceholder")} libelleEffacer={t("searchClear")} />
          </div>
          {recherche && <p className="m-0 text-sm text-page-muted" data-resultats>{t("searchResults", { n: bibliotheques.length, formatted: nombre(bibliotheques.length) })}</p>}
        </div>
      )}

      {bibliotheques.length === 0 ? (
        recherche && total > 0
          ? <EtatVide icone={Handshake} message={t("noResults", { q: recherche })} data-associees-aucun-resultat />
          : <EtatVide icone={Handshake} message={t("empty")} detail={t("emptyDetail")} data-associees-vide />
      ) : (
        <ul className="m-0 grid list-none gap-5 p-0 md:grid-cols-2 xl:grid-cols-3" aria-label={t("listLabel")} data-associees>
          {bibliotheques.map((b) => (
            <li key={b.id} className="card flex h-full flex-col p-5" data-associee={b.id}>
              <div className="flex items-center gap-3.5">
                <LogoBibliotheque bibliotheque={{ id: b.id, nom: b.nom, logoUrl: null }} />
                <div className="min-w-0 flex-1">
                  <h2 className="m-0 truncate text-lg font-bold text-page-fg" data-nom-associee><bdi>{b.nom}</bdi></h2>
                  {b.telephone && (
                    <div className="mt-0.5 flex items-center gap-1.5 text-sm text-page-muted">
                      <Phone className="size-3.5 shrink-0" aria-hidden="true" /><span dir="ltr" data-telephone>{b.telephone}</span>
                    </div>
                  )}
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-page-subtle">
                    <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" /><span data-date-creation>{t("card.created", { date: dateCourte(b.dateCreation) })}</span>
                  </div>
                </div>
              </div>

              <dl className="m-0 mt-4 grid grid-cols-3 gap-2">
                {[
                  { cle: "livres", libelle: t("card.books"), valeur: nombre(b.nombreLivres) },
                  { cle: "exemplaires", libelle: t("card.copies"), valeur: nombre(b.exemplaires) },
                  { cle: "commission", libelle: t("card.commission"), valeur: pourcentage(b.commission) },
                ].map((c) => (
                  <div key={c.cle} className="rounded-xl bg-[#f4f6f3] px-3 py-2.5" data-carte-valeur={c.cle}>
                    <dt className="text-xs font-medium text-page-muted">{c.libelle}</dt>
                    <dd className="m-0 mt-1 text-lg font-bold text-page-fg tabular-nums">{c.valeur}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-auto flex items-center gap-2 border-t border-card-border pt-4 [margin-top:1rem]">
                <Link href={`/bibliotheques-associees/${b.id}`} className="btn btn-soft inline-flex h-10 flex-1 items-center justify-center gap-1.5 no-underline" data-ouvrir-associee>
                  {t("card.open")}<ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
                </Link>
                <button type="button" className="btn btn-light flex size-10 shrink-0 items-center justify-center rounded-xl p-0" onClick={() => setEdition({ cle: Date.now(), bibliotheque: b })}
                  aria-label={t("card.edit", { name: b.nom })} title={t("card.edit", { name: b.nom })} data-modifier-associee>
                  <Pencil className="size-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {ajout > 0 && (
        <FicheAssocieeModal key={ajout} action={creerBibliothequeAssociee} onHide={() => setAjout(0)}
          onSuccess={(_nom, id) => { setAjout(0); router.push(`/bibliotheques-associees/${id}`); }} />
      )}
      {edition && (
        <FicheAssocieeModal key={edition.cle} bibliotheque={edition.bibliotheque} action={modifierBibliothequeAssociee.bind(null, edition.bibliotheque.id)}
          onHide={() => setEdition(null)} onSuccess={() => { setEdition(null); router.refresh(); }} />
      )}
    </section>
  );
}
