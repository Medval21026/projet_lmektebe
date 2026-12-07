import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { BookOpen, Coins, Layers, ShoppingBag } from "lucide-react";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { LivresManager } from "@/components/livres/livres-manager";
import { StatCard } from "@/components/livres/stat-card";
import { cheminLivres } from "@/components/livres/statistiques-librairie";
import { listerLivresLibrairie, ventesParLivreLibrairie } from "@/lib/livres/librairie";
import { calculerStatistiques } from "@/lib/livres/statistiques";
import { TYPES_LIVRE, type TypeLivre } from "@/lib/livres/types";

type Props = { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

/** Type demandé dans l'URL (?type=petit) ; toute autre valeur = tous les types. */
function lireType(brut: string | string[] | undefined): TypeLivre | null {
  return typeof brut === "string" && (TYPES_LIVRE as readonly string[]).includes(brut) ? (brut as TypeLivre) : null;
}

export const generateMetadata = () => sectionMetadata("myBooks");

/** « Mes livres » : statistiques du type affiché, filtre par type et livres de ma librairie. */
export default async function MesLivresPage({ searchParams }: Props) {
  const type = lireType((await searchParams).type);

  let donnees;
  try {
    const [livres, ventes] = await Promise.all([listerLivresLibrairie(), ventesParLivreLibrairie()]);
    donnees = { livres, ventes };
  } catch (e) {
    console.error("Chargement de « Mes livres » :", e);
    return <ErreurChargement />;
  }
  const { livres, ventes } = donnees;

  const t = await getTranslations("librairie");
  const tTypes = await getTranslations("common.bookTypes");
  const format = await getFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", maximumFractionDigits: 0, numberingSystem: "latn" });

  const affiches = type ? livres.filter((l) => l.type === type) : livres;
  // Statistiques des livres affichés (tous, ou ceux du type choisi)
  const stats = calculerStatistiques(affiches, ventes);
  const filtres: { valeur: TypeLivre | null; libelle: string; nombre: number }[] = [
    { valeur: null, libelle: t("books.all"), nombre: livres.length },
    ...TYPES_LIVRE.map((v) => ({ valeur: v, libelle: tTypes(v), nombre: livres.filter((l) => l.type === v).length })),
  ];

  return (
    <LivresManager
      typeParDefaut={type ?? undefined}
      livres={affiches}
      messageVide={type ? t("books.emptyFiltered") : t("books.empty")}
      entete={
        <>
          <h2 className="m-0 text-xl font-semibold text-page-fg">{t("books.title")}</h2>
          <p className="m-0 mt-1 text-sm text-page-muted">{t("books.intro")}</p>
        </>
      }
    >
      {/* Statistiques : bandeau du haut, 4 tuiles d'un quart de largeur */}
      <section aria-label={t("books.statsLabel")} className="grid grid-cols-2 gap-4 lg:grid-cols-4" data-stats="livres">
        <StatCard compact icon={BookOpen} tone="green" value={nombre(stats.nombreLivres)} label={t("stats.books")}
          hint={type ? t("stats.booksHintType", { type: tTypes(type) }) : t("stats.booksHint")} />
        <StatCard compact icon={Layers} tone="green" value={nombre(stats.exemplaires)} label={t("stats.copies")}
          hint={t("stats.copiesHint", { count: stats.enRupture, n: nombre(stats.enRupture) })} />
        <StatCard compact icon={Coins} tone="slate" value={montant(stats.valeurStock)} label={t("stats.stockValue")} hint={t("stats.stockValueHint")} />
        <StatCard compact icon={ShoppingBag} tone="amber" value={nombre(stats.exemplairesVendus)} label={t("stats.sold")} hint={t("stats.soldHintSince")} />
      </section>

      {/* Filtre par type : liens (URL partageable, conservée au rafraîchissement) */}
      <nav aria-label={t("books.filterLabel")} className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium text-page-muted">{t("books.filterLabel")}</span>
        <ul className="m-0 inline-flex max-w-full list-none gap-1 overflow-x-auto rounded-lg border border-card-border bg-white p-1">
          {filtres.map((f) => {
            const actif = f.valeur === type;
            return (
              <li key={f.valeur ?? "tous"}>
                <Link
                  href={cheminLivres(f.valeur)}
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
