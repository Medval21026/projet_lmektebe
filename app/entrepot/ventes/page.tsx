import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ChevronDown, Receipt } from "lucide-react";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { PageHeader } from "@/components/ui/page-header";
import { FiltrePeriode } from "@/components/entrepot/filtre-periode";
import { Pagination } from "@/components/entrepot/pagination";
import { BoutonVenteMultiple } from "@/components/entrepot/vente-multiple-modal";
import { vendrePlusieursLivresEntrepot } from "@/app/entrepot/actions";
import { lignesVentesEntrepot, listerLivresEntrepot, listerVentesEntrepot } from "@/lib/livres/entrepot";
import { dansPeriode, lirePage, lirePeriode, TAILLE_PAGE_ENTREPOT, totalLignes, type CodePeriode, type Periode } from "@/lib/livres/entrepot-types";
import { FUSEAU } from "@/lib/livres/rapports-types";
import { jourLocal } from "@/lib/livres/reglements-types";
import { formaterMontant } from "@/lib/format/montant";

type Props = { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

export const generateMetadata = () => sectionMetadata("warehouseSales");

const PAR_DEFAUT: CodePeriode = "tout";

/** Paramètres d'URL décrivant la période (conservés par la pagination). */
const parametresPeriode = (p: Periode): Record<string, string> =>
  p.code === "perso" ? { ...(p.du ? { du: p.du } : {}), ...(p.au ? { au: p.au } : {}) } : p.code !== PAR_DEFAUT ? { periode: p.code } : {};

/**
 * Ventes de l'Entrepôt : nouvelle vente (un ou plusieurs livres), totaux de la
 * période et historique paginé ; chaque vente se déplie pour voir ses lignes
 * (livre, quantité, prix appliqué, total).
 */
export default async function VentesEntrepotPage({ searchParams }: Props) {
  const parametres = await searchParams;
  const periode = lirePeriode(parametres, jourLocal(new Date()), PAR_DEFAUT);
  const page = lirePage(parametres.page);

  let donnees;
  try {
    const [livres, historique, lignes] = await Promise.all([listerLivresEntrepot(), listerVentesEntrepot(periode, page), lignesVentesEntrepot()]);
    donnees = { livres, historique, lignes: lignes.filter((l) => dansPeriode(l.jour, periode)) };
  } catch (e) {
    console.error("Chargement des ventes de l'entrepôt :", e);
    return <ErreurChargement />;
  }
  const { livres, historique, lignes } = donnees;

  const t = await getTranslations("entrepot.sales");
  const tn = await getTranslations("nav");
  const tp = await getTranslations("pages");
  const tTypes = await getTranslations("common.bookTypes");
  const format = await getFormatter();
  const locale = await getLocale();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);
  const date = (iso: string) => format.dateTime(new Date(iso), { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: FUSEAU, numberingSystem: "latn" });

  const nombreVentes = new Set(lignes.map((l) => l.venteId)).size;
  const quantite = lignes.reduce((s, l) => s + l.quantite, 0);
  const chiffreAffaires = totalLignes(lignes);

  return (
    <section className="space-y-6" data-espace="entrepot">
      <PageHeader titre={tn("warehouseSales")} description={tp("warehouseSales")}
        actions={<BoutonVenteMultiple livres={livres} vendre={vendrePlusieursLivresEntrepot} />} />

      <FiltrePeriode chemin="/entrepot/ventes" periode={periode} parDefaut={PAR_DEFAUT} />

      {/* Totaux de la période */}
      <div className="grid gap-4 sm:grid-cols-3" data-totaux-ventes>
        {[
          { libelle: t("count"), valeur: nombre(nombreVentes), cle: "ventes" },
          { libelle: t("copies"), valeur: nombre(quantite), cle: "exemplaires" },
          { libelle: t("revenue"), valeur: montant(chiffreAffaires), cle: "ca" },
        ].map((c) => (
          <div key={c.cle} className="card p-4" data-total={c.cle}>
            <p className="m-0 text-sm font-medium text-page-muted">{c.libelle}</p>
            <p className="m-0 mt-1 whitespace-nowrap text-2xl font-bold text-page-fg tabular-nums" data-valeur>{c.valeur}</p>
          </div>
        ))}
      </div>

      <section className="card" aria-labelledby="historique-ventes-titre">
        <div className="card-body space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="historique-ventes-titre" className="m-0 text-lg font-bold text-page-fg">{t("history")}</h2>
            <span className="text-sm text-page-muted" data-nombre-ventes={historique.total}>{t("results", { n: historique.total, formatted: nombre(historique.total) })}</span>
          </div>

          {historique.ventes.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-card-border px-4 py-12 text-center" data-aucune-vente>
              <Receipt className="size-9 text-page-subtle" aria-hidden="true" />
              <p className="m-0 text-sm text-page-muted">{periode.code === "tout" ? t("empty") : t("emptyPeriod")}</p>
            </div>
          ) : (
            <ul className="m-0 list-none space-y-2 p-0" data-liste-ventes>
              {historique.ventes.map((v) => (
                <li key={v.id} data-vente={v.id}>
                  <details className="group rounded-xl border border-card-border bg-white open:shadow-sm">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 rounded-xl px-4 py-3 hover:bg-[#f7f9f7] [&::-webkit-details-marker]:hidden">
                      <span className="text-sm font-bold text-page-fg" dir="ltr">#{v.id}</span>
                      <span className="text-sm text-page-muted tabular-nums" dir="ltr" data-date-vente>{date(v.date)}</span>
                      <span className="text-sm text-page-muted">{t("summary", { books: v.lignes.length, copies: v.quantite })}</span>
                      <span className="ms-auto text-base font-bold text-[#17533a] tabular-nums" data-total-vente>{montant(v.total)}</span>
                      <ChevronDown className="size-4 text-page-muted transition-transform group-open:rotate-180" aria-hidden="true" />
                    </summary>
                    <div className="overflow-x-auto border-t border-card-border px-4 py-3">
                      <table className="w-full min-w-[32rem] text-sm" data-detail-vente>
                        <caption className="sr-only">{t("detailCaption", { id: v.id })}</caption>
                        <thead>
                          <tr className="text-xs text-page-muted">
                            <th scope="col" className="pb-2 text-start font-medium">{t("colBook")}</th>
                            <th scope="col" className="pb-2 text-start font-medium">{t("colType")}</th>
                            <th scope="col" className="pb-2 text-end font-medium">{t("colQuantity")}</th>
                            <th scope="col" className="pb-2 text-end font-medium">{t("colUnitPrice")}</th>
                            <th scope="col" className="pb-2 text-end font-medium">{t("colTotal")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {v.lignes.map((l) => (
                            <tr key={l.livreId} className="border-t border-[#eef2ee]" data-ligne-detail={l.livreId}>
                              <td className="py-2 font-medium text-page-fg"><bdi>{l.nom}</bdi></td>
                              <td className="py-2 text-page-muted">{tTypes(l.type)}</td>
                              <td className="py-2 text-end tabular-nums">{nombre(l.quantite)}</td>
                              <td className="py-2 text-end tabular-nums">{montant(l.prixUnitaire)}</td>
                              <td className="py-2 text-end font-semibold tabular-nums">{montant(l.total)}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="border-t-2 border-[#d9e2db]">
                            <th scope="row" colSpan={2} className="pt-2 text-start font-bold text-page-fg">{t("colTotal")}</th>
                            <td className="pt-2 text-end font-bold tabular-nums">{nombre(v.quantite)}</td>
                            <td />
                            <td className="pt-2 text-end font-bold text-[#17533a] tabular-nums">{montant(v.total)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}

          <Pagination chemin="/entrepot/ventes" page={page} total={historique.total} parPage={TAILLE_PAGE_ENTREPOT} parametres={parametresPeriode(periode)} />
        </div>
      </section>
    </section>
  );
}
