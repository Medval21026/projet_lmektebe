import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ChevronRight, CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import { SEUIL_STOCK_FAIBLE, TYPES_LIVRE, type Livre, type ProprieteLivre, type TypeLivre } from "@/lib/livres/types";

/** « Mes livres », dans une section (Mes livres par défaut, ou livres de commerce) et éventuellement un type. */
export function cheminLivres(type?: TypeLivre | null, propriete?: ProprieteLivre | null): string {
  const params = new URLSearchParams();
  if (propriete === "achete") params.set("propriete", propriete); // « Mes livres » = section par défaut
  if (type) params.set("type", type);
  const requete = params.toString();
  return requete ? `/librairie/livres?${requete}` : "/librairie/livres";
}

/**
 * Livres par type : barres horizontales (une seule teinte), dans l'ordre fixe
 * petit → moyen → grand, valeur au bout de la barre. Chaque ligne mène aux livres du type.
 */
export async function RepartitionTypes({ livres }: { livres: Livre[] }) {
  const t = await getTranslations("librairie.dashboard");
  const tTypes = await getTranslations("common.bookTypes");
  const format = await getFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });

  const lignes = TYPES_LIVRE.map((type) => {
    const siens = livres.filter((l) => l.type === type);
    return { type, nom: tTypes(type), livres: siens.length, exemplaires: siens.reduce((s, l) => s + l.stock, 0) };
  });
  const max = Math.max(1, ...lignes.map((l) => l.livres));

  return (
    <section className="card h-full" aria-labelledby="repartition-titre">
      <div className="card-body p-5">
        <h3 id="repartition-titre" className="m-0 text-base font-semibold text-page-fg">{t("byType")}</h3>
        <p className="m-0 mt-0.5 text-xs text-page-muted">{t("byTypeHint")}</p>
        <ul className="m-0 mt-4 list-none space-y-1 p-0">
          {lignes.map((l) => {
            const detail = t("typeRow", { name: l.nom, books: nombre(l.livres), copies: nombre(l.exemplaires) });
            return (
              <li key={l.type}>
                <Link href={cheminLivres(l.type)} title={detail} aria-label={detail} data-repartition={l.type}
                  className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)_2.5rem] items-center gap-3 rounded-md px-2 py-1.5 text-sm no-underline hover:bg-[#f4f6f9] focus-visible:outline-2 focus-visible:outline-accent">
                  <span className="truncate text-page-fg">{l.nom}</span>
                  {/* barre : bout arrondi côté valeur, carré côté ligne de base */}
                  <span className="h-2.5" aria-hidden="true">
                    {l.livres > 0 && (
                      <span className="block h-full rounded-e-[4px] bg-[#22804f]" style={{ width: `${(l.livres / max) * 100}%` }} />
                    )}
                  </span>
                  <span className="text-end font-semibold tabular-nums text-page-fg">{nombre(l.livres)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/** Livres en rupture ou à stock faible (statut = icône + libellé, jamais la couleur seule). */
export async function LivresAReapprovisionner({ livres }: { livres: Livre[] }) {
  const t = await getTranslations("librairie.dashboard");
  const tTypes = await getTranslations("common.bookTypes");
  const format = await getFormatter();
  const locale = await getLocale();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const LIMITE = 6;

  const concernes = livres
    .filter((l) => l.stock <= SEUIL_STOCK_FAIBLE)
    .sort((a, b) => a.stock - b.stock || a.nom.localeCompare(b.nom, locale));

  return (
    <section className="card h-full" aria-labelledby="reappro-titre">
      <div className="card-body p-5">
        <h3 id="reappro-titre" className="m-0 text-base font-semibold text-page-fg">{t("watch")}</h3>
        <p className="m-0 mt-0.5 text-xs text-page-muted">{t("watchHint", { threshold: nombre(SEUIL_STOCK_FAIBLE) })}</p>

        {livres.length === 0 ? (
          <p className="m-0 mt-4 text-sm text-page-muted">{t("noBooks")}</p>
        ) : concernes.length === 0 ? (
          <p className="m-0 mt-4 flex items-center gap-2 text-sm text-page-fg">
            <CircleCheck className="size-4 text-[#22804f]" aria-hidden="true" />
            {t("allGood", { threshold: nombre(SEUIL_STOCK_FAIBLE) })}
          </p>
        ) : (
          <ul className="m-0 mt-3 list-none divide-y divide-card-border p-0">
            {concernes.slice(0, LIMITE).map((l) => {
              const rupture = l.stock === 0;
              return (
                <li key={l.id}>
                  <Link href={cheminLivres(l.type, l.propriete)} data-reappro={l.id}
                    className="flex items-center gap-3 rounded-md px-1 py-2.5 text-sm no-underline hover:bg-[#f4f6f9] focus-visible:outline-2 focus-visible:outline-accent">
                    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${rupture ? "bg-red-50 text-red-800" : "bg-[#fdf3e2] text-[#7a4700]"}`}>
                      {rupture ? <CircleAlert className="size-3.5" aria-hidden="true" /> : <TriangleAlert className="size-3.5" aria-hidden="true" />}
                      {rupture ? t("outOfStock") : t("lowStock")}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-page-fg">{l.nom}</span>
                      <span className="block truncate text-xs text-page-muted">{tTypes(l.type)}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-page-fg">{t("copiesLeft", { n: nombre(l.stock) })}</span>
                    <ChevronRight className="size-4 shrink-0 text-page-subtle rtl:rotate-180" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {concernes.length > LIMITE && (
          <p className="m-0 mt-2 text-xs text-page-muted">{t("more", { n: nombre(concernes.length - LIMITE) })}</p>
        )}
      </div>
    </section>
  );
}
