import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Banknote, BookOpen, HandCoins, Layers, PackageCheck, ShoppingBag, Store } from "lucide-react";
import { BRAND_NAME } from "@/i18n/brand";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { StatCard } from "@/components/livres/stat-card";
import { LivresPlusVendus } from "@/components/livres/livres-plus-vendus";
import { BibliothequeEntete } from "@/components/autres/bibliotheque-entete";
import { LivresBibliotheque } from "@/components/autres/livres-bibliotheque";
import { RepartitionVentes } from "@/components/autres/repartition-ventes";
import { lireBibliothequeAutres, listerLivresBibliotheque, statistiquesBibliotheque } from "@/lib/livres/autres";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const b = /^\d{1,15}$/.test(id) ? await lireBibliothequeAutres(Number(id)).catch(() => null) : null;
  const t = await getTranslations("nav");
  return { title: { absolute: `${b?.nom ?? t("otherLibraries")} · ${BRAND_NAME}` } };
}

/**
 * Page d'UNE bibliothèque des autres : informations, statistiques propres
 * (filtrées par son identifiant), graphiques, et ses livres.
 */
export default async function BibliothequePage({ params }: Props) {
  const { id } = await params;
  if (!/^\d{1,15}$/.test(id)) notFound();
  let donnees;
  try {
    const bibliotheque = await lireBibliothequeAutres(Number(id));
    if (bibliotheque) {
      const livres = await listerLivresBibliotheque(bibliotheque.id);
      donnees = { bibliotheque, livres, stats: await statistiquesBibliotheque(bibliotheque.id, livres) };
    }
  } catch (e) {
    console.error("Chargement d'une bibliothèque des autres :", e);
    return <ErreurChargement />;
  }
  if (!donnees) notFound();
  const { bibliotheque, livres, stats } = donnees;
  const t = await getTranslations("autres.stats");
  const format = await getFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", minimumFractionDigits: 0, maximumFractionDigits: 2, numberingSystem: "latn" });

  return (
    <section className="space-y-6">
      <BibliothequeEntete bibliotheque={bibliotheque} />

      {/* Statistiques de CETTE bibliothèque uniquement */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" data-stats="bibliotheque">
        <StatCard compact icon={BookOpen} tone="green" value={nombre(stats.livresDifferents)} label={t("books")} />
        <StatCard compact icon={PackageCheck} tone="green" value={nombre(stats.quantiteDeposee)} label={t("deposited")} />
        <StatCard compact icon={ShoppingBag} tone="amber" value={nombre(stats.quantiteVendue)} label={t("sold")} />
        <StatCard compact icon={Layers} tone="slate" value={nombre(stats.quantiteRestante)} label={t("remaining")} />
        <StatCard compact icon={Banknote} tone="amber" value={montant(stats.chiffreAffaires)} label={t("revenue")} />
        <StatCard compact icon={HandCoins} tone="green" value={montant(stats.commission)} label={t("commission")} />
        <StatCard compact icon={Store} tone="slate" value={montant(stats.montantBibliotheque)} label={t("library")} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <LivresPlusVendus livres={stats.plusVendus} />
        <RepartitionVentes commission={stats.commission} bibliotheque={stats.montantBibliotheque} />
      </div>

      <LivresBibliotheque bibliothequeId={bibliotheque.id} commission={bibliotheque.commission} livres={livres} />
    </section>
  );
}
