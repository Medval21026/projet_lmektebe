import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { BookCopy, BookOpen, Banknote, Coins, Layers, ShoppingBag } from "lucide-react";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { StatCard } from "@/components/livres/stat-card";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { LivresPlusVendus } from "@/components/livres/livres-plus-vendus";
import { BoutonVenteGroupe } from "@/components/livres/vente-groupe/bouton-vente-groupe";
import { enregistrerPdfVenteGroupe, vendreParGroupe } from "./paiements/actions";
import {
  listerLivresLibrairie,
  statistiquesLibrairie,
  ventesParLivreLibrairie,
} from "@/lib/livres/librairie";
import { livresPlusVendus } from "@/lib/livres/plus-vendus";

export const generateMetadata = () => sectionMetadata("bookstore");

/** « Ma librairie » : les chiffres importants de mes livres. */
export default async function LibrairiePage() {
  let donnees;
  try {
    const [livres, ventes, plusVendus] = await Promise.all([listerLivresLibrairie(), ventesParLivreLibrairie(), livresPlusVendus()]);
    donnees = { livres, stats: await statistiquesLibrairie(livres, ventes), plusVendus };
  } catch (e) {
    console.error("Chargement de « Ma librairie » :", e);
    return <ErreurChargement />;
  }
  const { livres, stats, plusVendus } = donnees;

  const t = await getTranslations("librairie");
  const format = await getFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", maximumFractionDigits: 0, numberingSystem: "latn" });

  return (
    <section className="space-y-6">
      <div className="flex justify-end">
        <div className="flex flex-wrap gap-2">
          <BoutonVenteGroupe
            livres={livres.map((l) => ({ id: l.id, nom: l.nom, prixVente: l.prixVente, stock: l.stock }))}
            vendre={vendreParGroupe}
            enregistrerPdf={enregistrerPdfVenteGroupe}
          />
          <Link href="/librairie/livres" className="btn btn-primary inline-flex shrink-0 items-center gap-2">
            <BookCopy className="size-4" aria-hidden="true" />
            {t("dashboard.openBooks")}
          </Link>
        </div>
      </div>

      {/* 5 tuiles compactes : stock (livres, exemplaires, valeur) puis ventes (exemplaires vendus, chiffre d'affaires) */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3" data-stats="librairie">
        <StatCard compact icon={BookOpen} tone="green" value={nombre(stats.nombreLivres)} label={t("stats.books")} hint={t("stats.booksHint")} />
        <StatCard compact icon={Layers} tone="green" value={nombre(stats.exemplaires)} label={t("stats.copies")}
          hint={t("stats.copiesHint", { count: stats.enRupture, n: nombre(stats.enRupture) })} />
        <StatCard compact icon={Coins} tone="slate" value={montant(stats.valeurStock)} label={t("stats.stockValue")} hint={t("stats.stockValueHint")} />
        <StatCard compact icon={ShoppingBag} tone="amber" value={nombre(stats.exemplairesVendus)} label={t("stats.sold")}
          hint={t("stats.soldHint", { count: stats.nombreVentes, n: nombre(stats.nombreVentes) })} />
        <StatCard compact icon={Banknote} tone="amber" value={montant(stats.chiffreAffaires)} label={t("stats.revenue")} hint={t("stats.revenueHint")} />
      </div>

      {/* Livres les plus vendus : la moitié de la largeur sur grand écran */}
      <div className="grid gap-4 lg:grid-cols-2">
        <LivresPlusVendus livres={plusVendus} />
      </div>
    </section>
  );
}
