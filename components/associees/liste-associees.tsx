"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { BookOpen, CalendarDays, ChevronRight, Handshake, Pencil, Percent, Phone, Plus, TrendingUp } from "lucide-react";
import { creerBibliothequeAssociee, modifierBibliothequeAssociee } from "@/app/bibliotheques-associees/actions";
import type { BibliothequeAssociee } from "@/lib/livres/associees-types";
import { LogoBibliotheque } from "@/components/autres/bibliotheques-liste";
import { PageHeader } from "@/components/ui/page-header";
import { EtatVide } from "@/components/ui/etat-vide";
import { ChampRecherche } from "@/components/livres/champ-recherche";
import { StatCard } from "@/components/livres/stat-card";
import { FicheAssocieeModal } from "./fiche-modal";

/** Date AAAA-MM-JJ affichée sans décalage de fuseau. */
export function useDateCourte() {
  const format = useFormatter();
  return (jour: string) => format.dateTime(new Date(`${jour}T12:00:00Z`), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC", numberingSystem: "latn" });
}

type Props = {
  /** Bibliothèques affichées (après la recherche et le filtre) */
  bibliotheques: BibliothequeAssociee[];
  /** Toutes les bibliothèques (statistiques) */
  toutes: BibliothequeAssociee[];
  /** Recherche actuelle (?q=), nom ou téléphone */
  recherche: string;
  /** Filtre de commission actuel (?commission=) */
  commission: "haute" | "basse" | null;
  seuil: number;
  compteurs: { tous: number; haute: number; basse: number };
};

/**
 * Liste des bibliothèques associées : mêmes statistiques, recherche et filtre par
 * commission que les Bibliothèques partenaires, puis une carte par bibliothèque.
 */
export function ListeAssociees({ bibliotheques, toutes, recherche, commission, seuil, compteurs }: Props) {
  const t = useTranslations("associees");
  const ta = useTranslations("autres");
  const tn = useTranslations("nav");
  const tp = useTranslations("pages");
  const format = useFormatter();
  const router = useRouter();
  const dateCourte = useDateCourte();
  const [ajout, setAjout] = useState(0);
  const [edition, setEdition] = useState<{ cle: number; bibliotheque: BibliothequeAssociee } | null>(null);
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const pourcentage = (n: number) => `${format.number(n, { maximumFractionDigits: 2, numberingSystem: "latn" })}%`;
  const total = toutes.length;

  // Statistiques de toutes les bibliothèques associées (comme les Bibliothèques partenaires)
  const totalLivres = toutes.reduce((s, b) => s + b.nombreLivres, 0);
  const moyenne = total ? toutes.reduce((s, b) => s + b.commission, 0) / total : 0;
  const maximum = toutes.reduce((m, b) => Math.max(m, b.commission), 0);
  const pourcentStat = (n: number) => `${format.number(n, { maximumFractionDigits: 1, numberingSystem: "latn" })}%`;

  const chemin = (c: "haute" | "basse" | null) => {
    const p = new URLSearchParams();
    if (recherche) p.set("q", recherche);
    if (c) p.set("commission", c);
    const r = p.toString();
    return r ? `/bibliotheques-associees?${r}` : "/bibliotheques-associees";
  };
  const filtres = [
    { valeur: null, libelle: ta("filters.all"), n: compteurs.tous },
    { valeur: "haute" as const, libelle: ta("filters.high", { value: `${seuil}%` }), n: compteurs.haute },
    { valeur: "basse" as const, libelle: ta("filters.low", { value: `${seuil}%` }), n: compteurs.basse },
  ];
  const boutonAjout = (
    <button type="button" className="btn btn-primary flex size-11 shrink-0 items-center justify-center rounded-xl p-0" onClick={() => setAjout(Date.now())}
      aria-label={t("addLibrary")} title={t("addLibrary")} data-ajouter-associee>
      <Plus className="size-5" aria-hidden="true" />
    </button>
  );

  return (
    <section className="space-y-6" data-espace="associees">
      <PageHeader titre={tn("associatedLibraries")} description={tp("associatedLibraries")} actions={total === 0 ? boutonAjout : undefined} />

      {total > 0 && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" data-stats="associees">
            <StatCard icon={Handshake} tone="green" value={nombre(total)} label={tn("associatedLibraries")} />
            <StatCard icon={BookOpen} tone="amber" value={nombre(totalLivres)} label={ta("stats.totalBooks")} />
            <StatCard icon={Percent} tone="blue" value={pourcentStat(moyenne)} label={ta("stats.averageCommission")} />
            <StatCard icon={TrendingUp} tone="rose" value={pourcentStat(maximum)} label={ta("stats.highestCommission")} />
          </div>

          {/* Recherche (nom ou téléphone), filtre par commission et ajout, comme les Bibliothèques partenaires */}
          <div className="card flex-row flex-wrap items-center gap-3 p-2.5" data-barre-recherche>
            <div className="order-1 min-w-0 flex-1 sm:w-72 sm:flex-none [&_form]:w-full! [&_form]:sm:ms-0!">
              <ChampRecherche valeurInitiale={recherche} chemin="/bibliotheques-associees" parametres={commission ? { commission } : {}}
                libelle={t("searchLabel")} placeholder={t("searchPlaceholder")} libelleEffacer={t("searchClear")} />
            </div>
            <nav aria-label={ta("filters.label")} className="order-3 w-full min-w-0 sm:order-2 sm:w-auto">
              <ul className="m-0 flex list-none gap-2 overflow-x-auto p-0 scrollbar-none">
                {filtres.map((f) => {
                  const actif = f.valeur === commission;
                  return (
                    <li key={f.valeur ?? "tous"}>
                      <Link href={chemin(f.valeur)} scroll={false} aria-current={actif ? "page" : undefined} data-filtre-commission={f.valeur ?? "tous"}
                        className={`inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-xl border px-4 text-sm font-semibold no-underline transition-colors ${actif ? "border-[#1b5e3b] bg-[#1b5e3b] text-white" : "border-card-border bg-white text-page-fg hover:bg-[#f2f5f2]"}`}>
                        {f.libelle}
                        <span className={`inline-flex min-w-6 justify-center rounded-full px-1.5 py-0.5 text-xs tabular-nums ${actif ? "bg-white/20" : "bg-[#eef2ee] text-page-muted"}`}>{nombre(f.n)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <div className="order-2 sm:order-3 sm:ms-auto">{boutonAjout}</div>
          </div>
          {recherche && <p className="m-0 text-sm text-page-muted" data-resultats>{t("searchResults", { n: bibliotheques.length, formatted: nombre(bibliotheques.length) })}</p>}
        </>
      )}

      {bibliotheques.length === 0 ? (
        recherche && total > 0
          ? <EtatVide icone={Handshake} message={t("noResults", { q: recherche })} data-associees-aucun-resultat />
          : commission && total > 0
            ? <EtatVide icone={Handshake} message={ta("filters.empty")} data-associees-aucun-resultat />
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
