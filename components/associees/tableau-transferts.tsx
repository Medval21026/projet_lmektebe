import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { History } from "lucide-react";
import { formaterMontant } from "@/lib/format/montant";
import { dateHeureTransfert, syntheseTransfert, totalLigneTransfert, type TransfertAssocie } from "@/lib/livres/associees-types";
import { EtatVide } from "@/components/ui/etat-vide";
import { BoutonPdfTransfert } from "./pdf-transfert";

type Props = {
  transferts: TransfertAssocie[];
  bibliotheque: { nom: string; telephone: string | null };
  messageVide: string;
};

/**
 * Historique des transferts d'UNE bibliothèque (Entrepôt -> bibliothèque) : une
 * carte par transfert avec sa référence, sa date et heure, chaque livre (quantité,
 * prix unitaire enregistré, total de la ligne, stock de l'Entrepôt juste après),
 * le nombre de livres et d'exemplaires et le total du transfert, et son bon PDF.
 * Lecture seule ; aucune vente.
 */
export async function TableauTransferts({ transferts, bibliotheque, messageVide }: Props) {
  const t = await getTranslations("associees.history");
  const tTypes = await getTranslations("common.bookTypes");
  const format = await getFormatter();
  const locale = await getLocale();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);

  if (transferts.length === 0) return <EtatVide icone={History} message={messageVide} data-transferts-vide />;

  return (
    <ul className="m-0 list-none space-y-4 p-0" data-transferts>
      {transferts.map((tr) => {
        const s = syntheseTransfert(tr.lignes);
        return (
          <li key={tr.id} className="card overflow-hidden" data-transfert={tr.id} data-total-transfert={s.total} data-exemplaires-transfert={s.exemplaires}>
            {/* En-tête : référence, date, nombre de livres / exemplaires, total, PDF */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-card-border bg-[#f7faf8] px-4 py-3">
              <div className="min-w-0">
                <h2 className="m-0 text-base font-bold text-page-fg">{t("transfer")} <bdi dir="ltr" data-reference>{tr.reference}</bdi></h2>
                <p className="m-0 mt-0.5 flex flex-wrap gap-x-2 text-xs text-page-muted">
                  <bdi dir="ltr" className="tabular-nums" data-date-transfert>{dateHeureTransfert(tr.date)}</bdi>
                  <span aria-hidden="true">·</span>
                  <span>{t("books", { n: s.livres, formatted: nombre(s.livres) })}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t("copies", { n: s.exemplaires, formatted: nombre(s.exemplaires) })}</span>
                </p>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-end">
                  <p className="m-0 text-xs text-page-muted">{t("transferTotal")}</p>
                  <p className="m-0 whitespace-nowrap text-lg font-bold tabular-nums text-[#17533a]" data-total>{montant(s.total)}</p>
                </div>
                <BoutonPdfTransfert transfert={tr} bibliotheque={bibliotheque} />
              </div>
            </div>

            {/* Mobile : une ligne par livre */}
            <ul className="m-0 list-none divide-y divide-card-border p-0 sm:hidden">
              {tr.lignes.map((l) => (
                <li key={l.id} className="px-4 py-2.5" data-ligne-transfert-mobile={l.id}>
                  <p className="m-0 text-sm font-medium text-page-fg">{l.livre} <span className="text-xs text-page-subtle">{tTypes(l.type)}</span></p>
                  <p className="m-0 mt-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs text-page-muted">
                    <span className="tabular-nums"><bdi dir="ltr">{nombre(l.quantite)} × {montant(l.prixVente)}</bdi></span>
                    <b className="whitespace-nowrap text-sm tabular-nums text-page-fg">{montant(totalLigneTransfert(l))}</b>
                  </p>
                  <p className="m-0 mt-0.5 text-[11px] text-page-subtle">{t("warehouseAfter")} : <span className="tabular-nums">{nombre(l.stockEntrepotApres)}</span></p>
                </li>
              ))}
            </ul>

            {/* Écran large : tableau */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="m-0 w-full text-sm">
                <thead className="text-xs text-page-muted">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 text-start font-semibold">{t("book")}</th>
                    <th scope="col" className="px-4 py-2.5 text-end font-semibold">{t("quantity")}</th>
                    <th scope="col" className="px-4 py-2.5 text-end font-semibold">{t("price")}</th>
                    <th scope="col" className="px-4 py-2.5 text-end font-semibold">{t("lineTotal")}</th>
                    <th scope="col" className="px-4 py-2.5 text-end font-semibold">{t("warehouseAfter")}</th>
                  </tr>
                </thead>
                <tbody>
                  {tr.lignes.map((l) => (
                    <tr key={l.id} className="border-t border-card-border" data-ligne-transfert={l.id}>
                      <td className="px-4 py-2.5">
                        <span className="font-medium text-page-fg" data-livre-ligne>{l.livre}</span>
                        <span className="ms-2 text-xs text-page-subtle">{tTypes(l.type)}</span>
                      </td>
                      <td className="px-4 py-2.5 text-end font-semibold tabular-nums" data-quantite-ligne={l.quantite}>{nombre(l.quantite)}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-end tabular-nums" data-prix-ligne={l.prixVente}>{montant(l.prixVente)}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-end font-semibold tabular-nums" data-total-ligne={totalLigneTransfert(l)}>{montant(totalLigneTransfert(l))}</td>
                      <td className="px-4 py-2.5 text-end tabular-nums text-page-muted" data-stock-apres={l.stockEntrepotApres}>{nombre(l.stockEntrepotApres)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-[#f7faf8]">
                  <tr className="border-t-2 border-[#dfe5df]">
                    <th scope="row" className="px-4 py-2.5 text-start font-semibold">{t("totalValue")}</th>
                    <td className="px-4 py-2.5 text-end font-bold tabular-nums">{nombre(s.exemplaires)}</td>
                    <td />
                    <td className="whitespace-nowrap px-4 py-2.5 text-end font-bold tabular-nums text-[#17533a]">{montant(s.total)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
