import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { BookCopy, BookOpen, Banknote, Coins, Layers, ShoppingBag, ShoppingCart } from "lucide-react";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { StatCard } from "@/components/livres/stat-card";
import { LivresAReapprovisionner, RepartitionCategories } from "@/components/livres/statistiques-librairie";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import {
  listerCategoriesLibrairie,
  listerLivresLibrairie,
  statistiquesLibrairie,
  ventesParLivreLibrairie,
} from "@/lib/livres/librairie";

export const generateMetadata = () => sectionMetadata("bookstore");

/** « Ma librairie » : les chiffres importants de mes livres. */
export default async function LibrairiePage() {
  let donnees;
  try {
    const [livres, categories, ventes] = await Promise.all([listerLivresLibrairie(), listerCategoriesLibrairie(), ventesParLivreLibrairie()]);
    donnees = { livres, categories, stats: await statistiquesLibrairie(livres, ventes) };
  } catch (e) {
    console.error("Chargement de « Ma librairie » :", e);
    return <ErreurChargement />;
  }
  const { livres, categories, stats } = donnees;

  const t = await getTranslations("librairie");
  const format = await getFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", maximumFractionDigits: 0, numberingSystem: "latn" });

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="m-0 max-w-2xl text-sm leading-6 text-page-muted">{t("dashboard.intro")}</p>
        <Link href="/librairie/livres" className="btn btn-primary inline-flex shrink-0 items-center gap-2 self-start sm:self-auto">
          <BookCopy className="size-4" aria-hidden="true" />
          {t("dashboard.openBooks")}
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-stats="librairie">
        <StatCard icon={BookOpen} tone="green" value={nombre(stats.nombreLivres)} label={t("stats.books")} hint={t("stats.booksHint")} />
        <StatCard icon={Layers} tone="green" value={nombre(stats.exemplaires)} label={t("stats.copies")}
          hint={t("stats.copiesHint", { count: stats.enRupture, n: nombre(stats.enRupture) })} />
        <StatCard icon={Coins} tone="slate" value={montant(stats.valeurStock)} label={t("stats.stockValue")} hint={t("stats.stockValueHint")} />
        <StatCard icon={ShoppingCart} tone="blue" value={nombre(stats.nombreAchats)} label={t("stats.purchases")} hint={t("stats.purchasesHint")} />
        <StatCard icon={ShoppingBag} tone="amber" value={nombre(stats.exemplairesVendus)} label={t("stats.sold")}
          hint={t("stats.soldHint", { count: stats.nombreVentes, n: nombre(stats.nombreVentes) })} />
        <StatCard icon={Banknote} tone="amber" value={montant(stats.chiffreAffaires)} label={t("stats.revenue")} hint={t("stats.revenueHint")} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <RepartitionCategories categories={categories} livres={livres} />
        <LivresAReapprovisionner livres={livres} />
      </div>
    </section>
  );
}
