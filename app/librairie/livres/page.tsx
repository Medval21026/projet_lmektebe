import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ChevronRight, FolderOpen } from "lucide-react";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { LivresManager } from "@/components/livres/livres-manager";
import { cheminCategorie } from "@/components/livres/statistiques-librairie";
import { nomCategorie } from "@/lib/livres/categories";
import { listerCategoriesLibrairie, listerLivresLibrairie } from "@/lib/livres/librairie";

export const generateMetadata = () => sectionMetadata("myBooks");

/** « Mes livres » : les catégories de ma librairie, et l'ajout d'un livre. */
export default async function MesLivresPage() {
  let donnees;
  try {
    const [livres, categories] = await Promise.all([listerLivresLibrairie(), listerCategoriesLibrairie()]);
    donnees = { livres, categories };
  } catch (e) {
    console.error("Chargement de « Mes livres » :", e);
    return <ErreurChargement />;
  }
  const { livres, categories } = donnees;

  const t = await getTranslations("librairie.books");
  const format = await getFormatter();
  const locale = await getLocale();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });

  return (
    <LivresManager
      categories={categories}
      entete={
        <>
          <h2 className="m-0 text-xl font-semibold text-page-fg">{t("title")}</h2>
          <p className="m-0 mt-1 text-sm text-page-muted">{t("intro")}</p>
        </>
      }
    >
      <nav aria-label={t("categoriesLabel")}>
        <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {categories.map((c) => {
            const siens = livres.filter((l) => l.categorie.id === c.id);
            const exemplaires = siens.reduce((s, l) => s + l.stock, 0);
            return (
              <li key={c.id}>
                <Link href={cheminCategorie(c.id)} data-categorie={c.id}
                  className="card group h-full no-underline transition-shadow duration-150 hover:shadow-md focus-visible:outline-2 focus-visible:outline-accent">
                  <span className="card-body flex items-center gap-4 p-5">
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#e8f5ee] text-[#22804f]">
                      <FolderOpen className="size-6" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 font-semibold text-page-fg">{nomCategorie(c, locale)}</span>
                      <span className="mt-0.5 block text-sm text-page-muted">
                        {t("booksCount", { count: siens.length, n: nombre(siens.length) })}
                        <span aria-hidden="true"> · </span>
                        {t("copiesCount", { count: exemplaires, n: nombre(exemplaires) })}
                      </span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-page-subtle transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </LivresManager>
  );
}
