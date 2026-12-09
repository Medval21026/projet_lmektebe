import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowDownLeft, ArrowUpRight, History, SlidersHorizontal } from "lucide-react";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { PageHeader } from "@/components/ui/page-header";
import { FiltrePeriode } from "@/components/entrepot/filtre-periode";
import { Pagination } from "@/components/entrepot/pagination";
import { listerLivresEntrepot, listerMouvementsEntrepot } from "@/lib/livres/entrepot";
import { lirePage, lirePeriode, SENS_MOUVEMENT, TAILLE_PAGE_ENTREPOT, type CodePeriode, type MouvementEntrepot, type Periode, type SensMouvement } from "@/lib/livres/entrepot-types";
import { FUSEAU } from "@/lib/livres/rapports-types";
import { jourLocal } from "@/lib/livres/reglements-types";

type Props = { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

export const generateMetadata = () => sectionMetadata("warehouseMovements");

const PAR_DEFAUT: CodePeriode = "tout";

/** Sens d'un mouvement : entrée (stock +), sortie (stock −) ; un ajustement suit son signe. */
const variation = (m: Pick<MouvementEntrepot, "type" | "quantite">) => (m.type === "sortie" ? -m.quantite : m.quantite);

/**
 * Mouvements de stock de l'Entrepôt UNIQUEMENT (systeme = 'entrepot') : ventes
 * (sorties), entrées et corrections (ajustements). Filtres : type, livre, période.
 * Historique en lecture seule : les mouvements sont définitifs.
 */
export default async function MouvementsEntrepotPage({ searchParams }: Props) {
  const parametres = await searchParams;
  const periode: Periode = lirePeriode(parametres, jourLocal(new Date()), PAR_DEFAUT);
  const page = lirePage(parametres.page);
  const sens = (SENS_MOUVEMENT as readonly unknown[]).includes(parametres.sens) ? (parametres.sens as SensMouvement) : null;
  const livreBrut = typeof parametres.livre === "string" && /^\d{1,12}$/.test(parametres.livre) ? Number(parametres.livre) : null;

  let donnees;
  try {
    const [livres, resultat] = await Promise.all([listerLivresEntrepot(), listerMouvementsEntrepot({ ...periode, sens, livreId: livreBrut }, page)]);
    donnees = { livres, resultat };
  } catch (e) {
    console.error("Chargement des mouvements de l'entrepôt :", e);
    return <ErreurChargement />;
  }
  const { livres, resultat } = donnees;
  const livreId = livreBrut !== null && livres.some((l) => l.id === livreBrut) ? livreBrut : null;

  const t = await getTranslations("entrepot.movements");
  const tn = await getTranslations("nav");
  const tp = await getTranslations("pages");
  const format = await getFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const date = (iso: string) => format.dateTime(new Date(iso), { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: FUSEAU, numberingSystem: "latn" });

  // Paramètres de l'URL (conservés d'un filtre à l'autre)
  const pPeriode: Record<string, string> = periode.code === "perso"
    ? { ...(periode.du ? { du: periode.du } : {}), ...(periode.au ? { au: periode.au } : {}) }
    : periode.code !== PAR_DEFAUT ? { periode: periode.code } : {};
  const pFiltres: Record<string, string> = { ...(sens ? { sens } : {}), ...(livreId ? { livre: String(livreId) } : {}) };
  const lienSens = (v: SensMouvement | null) => {
    const q = new URLSearchParams({ ...pPeriode, ...(livreId ? { livre: String(livreId) } : {}), ...(v ? { sens: v } : {}) }).toString();
    return q ? `/entrepot/mouvements?${q}` : "/entrepot/mouvements";
  };

  const libelle = (m: MouvementEntrepot) => (m.type === "ajustement" ? (m.quantite > 0 ? t("kinds.entryAdjust") : t("kinds.correction")) : t(`kinds.${m.type}`));
  const styles = (m: MouvementEntrepot) => variation(m) > 0
    ? { icone: ArrowDownLeft, pastille: "bg-[#e8f1eb] text-[#1b5e3b]", valeur: "text-[#1b5e3b]" }
    : m.type === "sortie"
      ? { icone: ArrowUpRight, pastille: "bg-[#e7eef9] text-[#2b5fb4]", valeur: "text-[#2b5fb4]" }
      : { icone: SlidersHorizontal, pastille: "bg-[#fbe9e7] text-[#b23b31]", valeur: "text-[#b23b31]" };

  return (
    <section className="space-y-6" data-espace="entrepot">
      <PageHeader titre={tn("warehouseMovements")} description={tp("warehouseMovements")} />

      <FiltrePeriode chemin="/entrepot/mouvements" periode={periode} parDefaut={PAR_DEFAUT} parametres={pFiltres} />

      {/* Type de mouvement et livre */}
      <div className="card flex-row flex-wrap items-center gap-3 p-2.5" data-filtres-mouvements>
        <nav aria-label={t("directionLabel")} className="min-w-0 max-w-full">
          <ul className="m-0 inline-flex max-w-full list-none gap-1 overflow-x-auto p-0 scrollbar-none">
            {([null, ...SENS_MOUVEMENT] as const).map((v) => {
              const actif = v === sens;
              return (
                <li key={v ?? "tous"}>
                  <Link href={lienSens(v)} scroll={false} aria-current={actif ? "page" : undefined} data-filtre-sens={v ?? "tous"}
                    className={`inline-flex items-center whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold no-underline transition-colors ${
                      actif ? "bg-[#1b5e3b] text-white" : "text-page-muted hover:bg-[#f2f5f2] hover:text-page-fg"
                    }`}>
                    {v ? t(`directions.${v}`) : t("directions.all")}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <form method="get" action="/entrepot/mouvements" className="flex flex-wrap items-end gap-2 xl:ms-auto" data-filtre-livre>
          {Object.entries({ ...pPeriode, ...(sens ? { sens } : {}) }).map(([cle, valeur]) => <input key={cle} type="hidden" name={cle} value={valeur} />)}
          <label className="text-xs font-medium text-page-muted">{t("book")}
            <select name="livre" defaultValue={livreId ? String(livreId) : ""} className="form-select form-select-sm mt-1 h-9 min-w-48 max-w-72">
              <option value="">{t("allBooks")}</option>
              {[...livres].sort((a, b) => a.nom.localeCompare(b.nom) || a.id - b.id).map((l) => (
                <option key={l.id} value={l.id}>{l.nom}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn-outline-secondary btn-sm h-9" data-appliquer-livre>{t("apply")}</button>
        </form>
      </div>

      <section className="card" aria-labelledby="historique-mouvements-titre">
        <div className="card-body space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="historique-mouvements-titre" className="m-0 text-lg font-bold text-page-fg">{t("history")}</h2>
            <span className="text-sm text-page-muted" data-nombre-mouvements={resultat.total}>{t("results", { n: resultat.total, formatted: nombre(resultat.total) })}</span>
          </div>

          {resultat.mouvements.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-card-border px-4 py-12 text-center" data-aucun-mouvement>
              <History className="size-9 text-page-subtle" aria-hidden="true" />
              <p className="m-0 text-sm text-page-muted">{periode.code === "tout" && !sens && !livreId ? t("empty") : t("emptyFiltered")}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm" data-table-mouvements>
                <caption className="sr-only">{t("history")}</caption>
                <thead>
                  <tr className="text-xs text-page-muted">
                    <th scope="col" className="pb-2 text-start font-medium">{t("colDate")}</th>
                    <th scope="col" className="pb-2 text-start font-medium">{t("colBook")}</th>
                    <th scope="col" className="pb-2 text-start font-medium">{t("colKind")}</th>
                    <th scope="col" className="pb-2 text-end font-medium">{t("colQuantity")}</th>
                  </tr>
                </thead>
                <tbody>
                  {resultat.mouvements.map((m) => {
                    const s = styles(m);
                    const delta = variation(m);
                    return (
                      <tr key={m.id} className="border-t border-[#eef2ee]" data-mouvement={m.id} data-type-mouvement={m.type}>
                        <td className="py-2.5 text-page-muted tabular-nums" dir="ltr">{date(m.date)}</td>
                        <td className="py-2.5 font-medium text-page-fg"><bdi>{m.nom}</bdi></td>
                        <td className="py-2.5">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${s.pastille}`}>
                            <s.icone className="size-3.5" aria-hidden="true" />{libelle(m)}
                          </span>
                        </td>
                        <td className={`py-2.5 text-end font-bold tabular-nums ${s.valeur}`} dir="ltr" data-variation={delta}>{delta > 0 ? "+" : "−"}{nombre(Math.abs(delta))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <Pagination chemin="/entrepot/mouvements" page={page} total={resultat.total} parPage={TAILLE_PAGE_ENTREPOT} parametres={{ ...pPeriode, ...pFiltres }} />
        </div>
      </section>
    </section>
  );
}
