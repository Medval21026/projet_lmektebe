import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, BookOpen, Coins, Layers, ShoppingBag } from "lucide-react";
import { BRAND_NAME } from "@/i18n/brand";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { LivresManager } from "@/components/livres/livres-manager";
import { StatCard } from "@/components/livres/stat-card";
import { cheminCategorie } from "@/components/livres/statistiques-librairie";
import { nomCategorie } from "@/lib/livres/categories";
import { listerCategoriesLibrairie, listerLivresLibrairie, ventesParLivreLibrairie } from "@/lib/livres/librairie";
import { calculerStatistiques } from "@/lib/livres/statistiques";
import { TYPES_LIVRE, type TypeLivre } from "@/lib/livres/types";

type Props = {
  params: Promise<{ categorieId: string }>;
  searchParams: Promise<{ [cle: string]: string | string[] | undefined }>;
};

/** Identifiant de catégorie valide (entier positif) ou null. */
function lireId(brut: string): number | null {
  return /^\d{1,15}$/.test(brut) && Number(brut) > 0 ? Number(brut) : null;
}

/** Type demandé dans l'URL (?type=petit) ; tout autre valeur = tous les types. */
function lireType(brut: string | string[] | undefined): TypeLivre | null {
  return typeof brut === "string" && (TYPES_LIVRE as readonly string[]).includes(brut) ? (brut as TypeLivre) : null;
}

export async function generateMetadata({ params }: Props) {
  const id = lireId((await params).categorieId);
  const t = await getTranslations("nav");
  const categorie = id ? (await listerCategoriesLibrairie().catch(() => [])).find((c) => c.id === id) : undefined;
  const titre = categorie ? `${nomCategorie(categorie, await getLocale())} · ${t("myBooks")}` : t("myBooks");
  return { title: { absolute: `${titre} · ${BRAND_NAME}` } };
}

/** Une catégorie de « Mes livres » : ses statistiques, le filtre par type et ses livres. */
export default async function CategoriePage({ params, searchParams }: Props) {
  const id = lireId((await params).categorieId);
  if (id === null) notFound();
  const type = lireType((await searchParams).type);

  let donnees;
  try {
    const [categories, livres, ventes] = await Promise.all([
      listerCategoriesLibrairie(),
      listerLivresLibrairie({ categorieId: id }),
      ventesParLivreLibrairie(),
    ]);
    donnees = { categories, livres, ventes };
  } catch (e) {
    console.error("Chargement de la catégorie :", e);
    return <ErreurChargement />;
  }
  const { categories, livres, ventes } = donnees;
  const categorie = categories.find((c) => c.id === id);
  if (!categorie) notFound();

  const t = await getTranslations("librairie");
  const tTypes = await getTranslations("common.bookTypes");
  const format = await getFormatter();
  const locale = await getLocale();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", maximumFractionDigits: 0, numberingSystem: "latn" });

  // Statistiques de toute la catégorie (indépendantes du filtre)
  const stats = calculerStatistiques(livres, ventes);
  const affiches = type ? livres.filter((l) => l.type === type) : livres;
  const filtres: { valeur: TypeLivre | null; libelle: string; nombre: number }[] = [
    { valeur: null, libelle: t("category.all"), nombre: livres.length },
    ...TYPES_LIVRE.map((v) => ({ valeur: v, libelle: tTypes(v), nombre: livres.filter((l) => l.type === v).length })),
  ];

  return (
    <LivresManager
      categories={categories}
      categorieParDefaut={categorie.id}
      livres={affiches}
      messageVide={type ? t("category.emptyFiltered") : t("category.empty")}
      entete={
        <>
          <Link href="/librairie/livres" className="inline-flex items-center gap-1.5 text-sm font-medium text-page-muted no-underline hover:text-page-fg">
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            {t("category.back")}
          </Link>
          <h2 className="m-0 mt-1 text-xl font-semibold text-page-fg">{nomCategorie(categorie, locale)}</h2>
        </>
      }
    >
      {/* Statistiques de la catégorie : bandeau du haut, 4 tuiles d'un quart de largeur */}
      <section aria-label={t("category.statsLabel")} className="grid grid-cols-2 gap-4 lg:grid-cols-4" data-stats="categorie">
        <StatCard compact icon={BookOpen} tone="green" value={nombre(stats.nombreLivres)} label={t("stats.books")} hint={t("stats.booksHintCategory")} />
        <StatCard compact icon={Layers} tone="green" value={nombre(stats.exemplaires)} label={t("stats.copies")}
          hint={t("stats.copiesHint", { count: stats.enRupture, n: nombre(stats.enRupture) })} />
        <StatCard compact icon={Coins} tone="slate" value={montant(stats.valeurStock)} label={t("stats.stockValue")} hint={t("stats.stockValueHint")} />
        <StatCard compact icon={ShoppingBag} tone="amber" value={nombre(stats.exemplairesVendus)} label={t("stats.sold")} hint={t("stats.soldHintCategory")} />
      </section>

      {/* Filtre par type : liens (URL partageable, conservée au rafraîchissement) */}
      <nav aria-label={t("category.filterLabel")} className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium text-page-muted">{t("category.filterLabel")}</span>
        <ul className="m-0 inline-flex max-w-full list-none gap-1 overflow-x-auto rounded-lg border border-card-border bg-white p-1">
          {filtres.map((f) => {
            const actif = f.valeur === type;
            return (
              <li key={f.valeur ?? "tous"}>
                <Link
                  href={f.valeur ? `${cheminCategorie(categorie.id)}?type=${f.valeur}` : cheminCategorie(categorie.id)}
                  scroll={false}
                  aria-current={actif ? "page" : undefined}
                  data-filtre={f.valeur ?? "tous"}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 sm:gap-2 sm:px-3 text-sm font-medium no-underline transition-colors ${
                    actif ? "bg-[#22804f] text-white" : "text-page-muted hover:bg-[#f4f6f9] hover:text-page-fg"
                  }`}
                >
                  {f.libelle}
                  <span className={`rounded-full px-1.5 text-xs tabular-nums ${actif ? "bg-white/20" : "bg-[#eef1f5]"}`}>{nombre(f.nombre)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </LivresManager>
  );
}
