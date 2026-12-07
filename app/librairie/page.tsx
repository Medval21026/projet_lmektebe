import { getTranslations } from "next-intl/server";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { LibrairieView } from "@/components/livres/librairie-view";
import { listerCategoriesLibrairie, listerLivresLibrairie, statistiquesLibrairie } from "@/lib/livres/librairie";

export const generateMetadata = () => sectionMetadata("bookstore");

export default async function LibrairiePage() {
  try {
    const [livres, categories, statistiques] = await Promise.all([
      listerLivresLibrairie(),
      listerCategoriesLibrairie(),
      statistiquesLibrairie(),
    ]);
    return <LibrairieView livres={livres} categories={categories} statistiques={statistiques} />;
  } catch (e) {
    console.error("Chargement de « Ma librairie » :", e);
    const t = await getTranslations("librairie.errors");
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        {t("load")}
      </div>
    );
  }
}
