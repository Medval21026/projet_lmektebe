"use client";

import { useFormatter, useTranslations, useLocale } from "next-intl";
import type { StatistiquesBibliotheque } from "@/lib/livres/autres-types";
import { formaterMontant } from "@/lib/format/montant";
import { FUSEAU } from "@/lib/livres/rapports-types";
import { ReglementBibliotheque } from "./reglement-bibliotheque";

type Props = { bibliothequeId: number; nom: string; stats: StatistiquesBibliotheque; jours: number; nombreReglements: number };

/**
 * Synthèse d'une bibliothèque (maquette) : carte « Stock » (titres, déposé,
 * vendu, restant, taux de vente) et carte « Finances » de la PÉRIODE EN COURS
 * (ventes, commission, part de la bibliothèque à régler) avec le compteur de
 * jours et « Faire le règlement ».
 */
export function SyntheseBibliotheque({ bibliothequeId, stats, jours, nombreReglements }: Props) {
  const t = useTranslations("autres.detail");
  const ts = useTranslations("autres.stats");
  const format = useFormatter();
  const locale = useLocale();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);
  // Taux de vente de la période : vendu depuis le dernier règlement / stock disponible pendant la période (restant + vendu)
  const disponible = stats.quantiteRestante + stats.quantiteVendue;
  const taux = disponible > 0 ? Math.round((stats.quantiteVendue / disponible) * 1000) / 10 : 0;
  const reste = stats.montantBibliotheque;
  const debutPeriode = format.dateTime(new Date(stats.periode.debut), { day: "2-digit", month: "2-digit", year: "numeric", timeZone: FUSEAU, numberingSystem: "latn" });

  const Case = ({ libelle, valeur, classe = "bg-[#f4f6f3]", texte = "text-page-fg", detail, ...rest }: { libelle: string; valeur: string; classe?: string; texte?: string; detail?: string; [d: `data-${string}`]: string | undefined }) => (
    <div className={`rounded-xl px-4 py-3.5 ${classe}`} {...rest}>
      <p className={`m-0 text-xs font-medium ${texte === "text-page-fg" ? "text-page-muted" : texte}`}>{libelle}</p>
      <p className={`m-0 mt-1.5 whitespace-nowrap text-lg font-bold tabular-nums sm:text-xl xl:text-2xl ${texte}`} data-stat-valeur>{valeur}</p>
      {detail && <p className={`m-0 mt-0.5 text-xs ${texte === "text-page-fg" ? "text-page-muted" : texte} opacity-80`}>{detail}</p>}
    </div>
  );

  return (
    <div className="grid gap-5 lg:grid-cols-2" data-stats="bibliotheque">
      {/* Stock */}
      <section className="card p-5" aria-labelledby="synthese-stock">
        <h2 id="synthese-stock" className="m-0 text-sm font-semibold text-page-muted">{t("stock")}</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Case libelle={ts("books")} valeur={nombre(stats.livresDifferents)} />
          <Case libelle={ts("deposited")} valeur={nombre(stats.quantiteDeposee)} />
          <Case libelle={ts("sold")} valeur={nombre(stats.quantiteVendue)} detail={t("soldSince", { date: debutPeriode })} data-vendu-periode={String(stats.quantiteVendue)} />
          <Case libelle={ts("remaining")} valeur={nombre(stats.quantiteRestante)} />
        </div>
        <div className="mt-4" data-taux-vente>
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="text-page-muted">{t("sellRate")}</span>
            <span className="font-bold text-page-fg tabular-nums" dir="ltr">{format.number(taux, { maximumFractionDigits: 1, numberingSystem: "latn" })}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#e6ebe6]" role="progressbar" aria-valuenow={taux} aria-valuemin={0} aria-valuemax={100} aria-label={t("sellRate")}>
            <div className="h-full rounded-full bg-[#1b5e3b]" style={{ width: `${Math.min(100, taux)}%`, minWidth: taux > 0 ? "0.5rem" : 0 }} />
          </div>
        </div>
      </section>

      {/* Finances */}
      <section className="card space-y-4 p-5" aria-labelledby="synthese-finances" data-finances-periode={stats.periode.debut}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 id="synthese-finances" className="m-0 text-sm font-semibold text-page-muted">{t("finance")}</h2>
          <span className="text-xs text-page-muted" data-debut-periode>{t("periodSince", { date: debutPeriode })}</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Case libelle={ts("revenue")} valeur={montant(stats.chiffreAffaires)} />
          <Case libelle={ts("commission")} valeur={montant(stats.commission)} classe="bg-[#e8f1eb]" texte="text-[#17533a]" />
          <Case libelle={t("owed")} valeur={montant(reste)} classe="bg-[#fbf1dc]" texte="text-[#7a5200]" data-reste-a-payer={String(reste)} />
        </div>
        <div className="border-t border-card-border pt-4">
          <ReglementBibliotheque bibliothequeId={bibliothequeId} debut={stats.periode.debut} premier={stats.periode.premier} jours={jours} nombreReglements={nombreReglements} />
        </div>
      </section>

    </div>
  );
}
