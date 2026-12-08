import { getTranslations } from "next-intl/server";
import { AlertTriangle } from "lucide-react";

/** Message affiché si les données de l'espace ne peuvent pas être chargées. */
export async function ErreurChargement() {
  const t = await getTranslations("librairie.errors");
  return (
    <div className="card border-[#f0c7c4]" role="alert">
      <div className="card-body flex items-center gap-3 p-4 text-sm text-[#8a2621]">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#fbe9e7] text-[#b23b31]"><AlertTriangle className="size-5" aria-hidden="true" /></span>
        {t("load")}
      </div>
    </div>
  );
}
