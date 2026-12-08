"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { StatistiquesBibliotheque } from "@/lib/livres/autres-types";

type Props = { bibliothequeId: number; nom: string; stats: StatistiquesBibliotheque };

/**
 * Synthèse d'une bibliothèque (maquette) : carte « Stock » (titres, déposé,
 * vendu, restant, taux de vente) et carte « Finances » (ventes, commission,
 * montant dû à la bibliothèque).
 */
export function SyntheseBibliotheque({ stats }: Props) {
  const t = useTranslations("autres.detail");
  const ts = useTranslations("autres.stats");
  const format = useFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", minimumFractionDigits: 0, maximumFractionDigits: 2, numberingSystem: "latn" });
  const taux = stats.quantiteDeposee > 0 ? Math.round((stats.quantiteVendue / stats.quantiteDeposee) * 1000) / 10 : 0;
  const reste = Math.max(0, Math.round((stats.montantBibliotheque - stats.totalRegle) * 100) / 100);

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
          <Case libelle={ts("sold")} valeur={nombre(stats.quantiteVendue)} />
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
      <section className="card p-5" aria-labelledby="synthese-finances">
        <h2 id="synthese-finances" className="m-0 text-sm font-semibold text-page-muted">{t("finance")}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Case libelle={ts("revenue")} valeur={montant(stats.chiffreAffaires)} />
          <Case libelle={ts("commission")} valeur={montant(stats.commission)} classe="bg-[#e8f1eb]" texte="text-[#17533a]" />
          <Case libelle={t("owed")} valeur={montant(reste)} classe="bg-[#fbf1dc]" texte="text-[#7a5200]"
            detail={stats.totalRegle > 0 ? t("owedDetail", { paid: montant(stats.totalRegle), total: montant(stats.montantBibliotheque) }) : undefined} data-reste-a-payer={String(reste)} />
        </div>
      </section>

    </div>
  );
}
