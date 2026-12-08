"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { BookOpen, ChevronRight, Download, Library, Pencil, Percent, Phone, Plus, TrendingUp } from "lucide-react";
import { creerBibliothequeAutres, modifierBibliothequeAutres } from "@/app/bibliotheques-autres/actions";
import type { BibliothequeAutre } from "@/lib/livres/autres-types";
import { ChampRecherche } from "@/components/livres/champ-recherche";
import { StatCard } from "@/components/livres/stat-card";
import { PageHeader } from "@/components/ui/page-header";
import { EtatVide } from "@/components/ui/etat-vide";
import { BibliothequeFormModal } from "./bibliotheque-form-modal";

/** Teintes des pastilles d'initiale (une par bibliothèque, selon son identifiant). */
const TEINTES = [
  "bg-[#e8f1eb] text-[#1b5e3b]", "bg-[#fbf1dc] text-[#9a6a00]", "bg-[#e7eef9] text-[#2b5fb4]",
  "bg-[#fbe9e7] text-[#b23b31]", "bg-[#f0ebfa] text-[#5b3fa8]", "bg-[#e3f3f1] text-[#1f6f66]",
];

/** Logo de la bibliothèque, ou son initiale dans une pastille teintée. */
export function LogoBibliotheque({ bibliotheque, taille = "size-14" }: { bibliotheque: Pick<BibliothequeAutre, "id" | "nom" | "logoUrl">; taille?: string }) {
  // Initiale du nom propre : sans « مكتبة / Bibliothèque », ni « دار », ni l'article « ال » (مكتبة الأمل -> أ)
  const nomPropre = bibliotheque.nom.trim()
    .replace(/^(مكتبة|Bibliothèque|Librairie)\s+/i, "")
    .replace(/^دار\s+/, "")
    .replace(/^ال(?=\p{L}{2})/u, "");
  const initiale = Array.from(nomPropre)[0] ?? "?";
  return (
    <span className={`flex ${taille} shrink-0 items-center justify-center overflow-hidden rounded-2xl text-2xl font-bold ${bibliotheque.logoUrl ? "border border-card-border bg-white" : TEINTES[bibliotheque.id % TEINTES.length]}`}>
      {bibliotheque.logoUrl
        ? <img src={bibliotheque.logoUrl} alt="" className="size-full object-contain p-1" />
        : <span aria-hidden="true">{initiale.toUpperCase()}</span>}
    </span>
  );
}

type Props = {
  bibliotheques: BibliothequeAutre[];
  /** Toutes les bibliothèques (statistiques) */
  toutes: BibliothequeAutre[];
  recherche: string;
  commission: "haute" | "basse" | null;
  seuil: number;
  compteurs: { tous: number; haute: number; basse: number };
};

/** Page principale : statistiques, recherche et filtres, une carte par bibliothèque partenaire. */
export function BibliothequesListe({ bibliotheques, toutes, recherche, commission, seuil, compteurs }: Props) {
  const t = useTranslations("autres");
  const tn = useTranslations("nav");
  const format = useFormatter();
  const router = useRouter();
  const [ajout, setAjout] = useState(0);
  const [edition, setEdition] = useState<{ cle: number; bibliotheque: BibliothequeAutre } | null>(null);
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const pourcentage = (n: number) => `${format.number(n, { maximumFractionDigits: 1, numberingSystem: "latn" })}%`;

  const totalLivres = toutes.reduce((s, b) => s + b.nombreLivres, 0);
  const moyenne = toutes.length ? toutes.reduce((s, b) => s + b.commission, 0) / toutes.length : 0;
  const maximum = toutes.reduce((m, b) => Math.max(m, b.commission), 0);

  const chemin = (c: "haute" | "basse" | null) => {
    const p = new URLSearchParams();
    if (recherche) p.set("q", recherche);
    if (c) p.set("commission", c);
    const r = p.toString();
    return r ? `/bibliotheques-autres?${r}` : "/bibliotheques-autres";
  };

  /** Export CSV (lisible par Excel) des bibliothèques affichées */
  const exporter = () => {
    const echapper = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lignes = [[t("csv.name"), t("csv.phone"), t("csv.commission"), t("csv.books")].map(echapper).join(";"),
      ...bibliotheques.map((b) => [b.nom, b.telephone ?? "", String(b.commission), String(b.nombreLivres)].map(echapper).join(";"))];
    const blob = new Blob(["﻿" + lignes.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: `${t("csv.file")}.csv` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const filtres = [
    { valeur: null, libelle: t("filters.all"), n: compteurs.tous },
    { valeur: "haute" as const, libelle: t("filters.high", { value: `${seuil}%` }), n: compteurs.haute },
    { valeur: "basse" as const, libelle: t("filters.low", { value: `${seuil}%` }), n: compteurs.basse },
  ];

  return (
    <section className="space-y-6">
      <PageHeader titre={tn("otherLibraries")} description={t("listHint")}
        actions={
          <>
            <button type="button" className="btn btn-outline-secondary inline-flex h-11 items-center gap-2 px-4" onClick={exporter} disabled={bibliotheques.length === 0} data-exporter>
              <Download className="size-4" aria-hidden="true" />{t("export")}
            </button>
            <button type="button" className="btn btn-primary inline-flex h-11 items-center gap-2 px-5" onClick={() => setAjout(Date.now())} data-ajouter-bibliotheque>
              <Plus className="size-4" aria-hidden="true" />{t("addLibrary")}
            </button>
          </>
        } />

      {toutes.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" data-stats="bibliotheques">
            <StatCard icon={Library} tone="green" value={nombre(toutes.length)} label={t("stats.partners")} />
            <StatCard icon={BookOpen} tone="amber" value={nombre(totalLivres)} label={t("stats.totalBooks")} />
            <StatCard icon={Percent} tone="blue" value={pourcentage(moyenne)} label={t("stats.averageCommission")} />
            <StatCard icon={TrendingUp} tone="rose" value={pourcentage(maximum)} label={t("stats.highestCommission")} />
          </div>

          {/* Recherche (nom ou téléphone) et filtre par commission */}
          <div className="card flex-col gap-3 p-2.5 sm:flex-row sm:items-center" data-barre-filtres>
            <div className="min-w-0 flex-1 [&_form]:w-full! [&_form]:sm:w-full!">
              <ChampRecherche valeurInitiale={recherche} chemin="/bibliotheques-autres" parametres={commission ? { commission } : {}}
                libelle={t("searchLabel")} placeholder={t("searchPlaceholder")} libelleEffacer={t("searchClear")} />
            </div>
            <nav aria-label={t("filters.label")}>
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
          </div>
          {recherche && <p className="m-0 text-sm text-page-muted" data-resultats>{t("searchResults", { n: bibliotheques.length, formatted: nombre(bibliotheques.length) })}</p>}
        </>
      )}

      {bibliotheques.length === 0 ? (
        <EtatVide icone={Library} message={recherche ? t("noResults", { q: recherche }) : commission ? t("filters.empty") : t("empty")} data-bibliotheques-vide />
      ) : (
        <ul className="m-0 grid list-none gap-5 p-0 md:grid-cols-2 xl:grid-cols-3" aria-label={t("listLabel")} data-bibliotheques>
          {bibliotheques.map((b) => (
            <li key={b.id} className="card flex h-full flex-col p-5" data-bibliotheque={b.id}>
              <div className="flex items-center gap-3.5">
                <LogoBibliotheque bibliotheque={b} />
                <div className="min-w-0 flex-1">
                  <h2 className="m-0 truncate text-lg font-bold text-page-fg" data-nom-bibliotheque><bdi>{b.nom}</bdi></h2>
                  {b.telephone && (
                    <div className="mt-0.5 flex items-center gap-1.5 text-sm text-page-muted">
                      <Phone className="size-3.5 shrink-0" aria-hidden="true" /><span dir="ltr" data-telephone>{b.telephone}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#f4f6f3] px-3.5 py-3">
                  <p className="m-0 text-xs font-medium text-page-muted">{t("card.books")}</p>
                  <p className="m-0 mt-1 text-sm text-page-muted"><span className="text-xl font-bold text-page-fg tabular-nums">{nombre(b.nombreLivres)}</span> {t("card.booksUnit", { n: b.nombreLivres })}</p>
                </div>
                <div className="rounded-xl bg-[#f4f6f3] px-3.5 py-3" data-commission>
                  <p className="m-0 text-xs font-medium text-page-muted">{t("card.commission")}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-xl font-bold text-[#17533a] tabular-nums">{pourcentage(b.commission)}</span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#dfe5df]" aria-hidden="true">
                      <span className="block h-full rounded-full bg-[#1b5e3b]" style={{ width: `${maximum > 0 ? (b.commission / maximum) * 100 : 0}%` }} />
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-auto flex items-center gap-2 border-t border-card-border pt-4 [margin-top:1rem]">
                <Link href={`/bibliotheques-autres/${b.id}`} className="btn btn-soft inline-flex h-10 flex-1 items-center justify-center gap-1.5 no-underline" data-voir-bibliotheque>
                  {t("card.details")}<ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
                </Link>
                <button type="button" className="btn btn-light flex size-10 shrink-0 items-center justify-center rounded-xl p-0" onClick={() => setEdition({ cle: Date.now(), bibliotheque: b })}
                  aria-label={t("card.edit", { name: b.nom })} title={t("card.edit", { name: b.nom })} data-modifier-carte>
                  <Pencil className="size-4" aria-hidden="true" />
                </button>
                {b.telephone ? (
                  <a href={`tel:${b.telephone.replace(/[^\d+]/g, "")}`} className="btn btn-light flex size-10 shrink-0 items-center justify-center rounded-xl p-0"
                    aria-label={t("card.call", { name: b.nom })} title={t("card.call", { name: b.nom })} data-appeler>
                    <Phone className="size-4" aria-hidden="true" />
                  </a>
                ) : (
                  <span className="btn btn-light disabled flex size-10 shrink-0 items-center justify-center rounded-xl p-0" aria-hidden="true"><Phone className="size-4" /></span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {ajout > 0 && (
        <BibliothequeFormModal key={ajout} action={creerBibliothequeAutres} onHide={() => setAjout(0)}
          onSuccess={(_nom, id) => { setAjout(0); router.push(`/bibliotheques-autres/${id}`); }} />
      )}
      {edition && (
        <BibliothequeFormModal key={edition.cle} bibliotheque={edition.bibliotheque} action={modifierBibliothequeAutres.bind(null, edition.bibliotheque.id)}
          onHide={() => setEdition(null)} onSuccess={() => { setEdition(null); router.refresh(); }} />
      )}
    </section>
  );
}
