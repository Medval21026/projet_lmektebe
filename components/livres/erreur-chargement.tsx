import { getTranslations } from "next-intl/server";

/** Message affiché si les données de l'espace ne peuvent pas être chargées. */
export async function ErreurChargement() {
  const t = await getTranslations("librairie.errors");
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
      {t("load")}
    </div>
  );
}
