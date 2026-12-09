import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { History } from "lucide-react";
import { formaterMontant } from "@/lib/format/montant";
import type { LigneTransfert } from "@/lib/livres/associees-types";
import { EtatVide } from "@/components/ui/etat-vide";

type Props = {
  lignes: LigneTransfert[];
  /** Vue générale : colonne « Bibliothèque » (avec lien vers son espace) */
  avecBibliotheque?: boolean;
  messageVide: string;
};

/**
 * Historique des transferts (Entrepôt -> bibliothèque associée) : date et heure,
 * bibliothèque, livre, quantité, prix enregistré dans la bibliothèque et stock
 * de l'Entrepôt juste après le transfert. Lecture seule ; aucune vente.
 */
export async function TableauTransferts({ lignes, avecBibliotheque = false, messageVide }: Props) {
  const t = await getTranslations("associees.history");
  const tTypes = await getTranslations("common.bookTypes");
  const format = await getFormatter();
  const locale = await getLocale();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const dateHeure = (iso: string) => format.dateTime(new Date(iso), { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nouakchott", numberingSystem: "latn" });

  if (lignes.length === 0) return <EtatVide icone={History} message={messageVide} data-transferts-vide />;

  // Lignes d'un même transfert regroupées visuellement (bordure plus marquée au changement de transfert)
  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="m-0 w-full min-w-[44rem] text-sm" data-transferts>
          <thead className="bg-[#f4f6f3] text-xs text-page-muted">
            <tr>
              <th scope="col" className="px-4 py-3 text-start font-semibold">{t("date")}</th>
              {avecBibliotheque && <th scope="col" className="px-4 py-3 text-start font-semibold">{t("library")}</th>}
              <th scope="col" className="px-4 py-3 text-start font-semibold">{t("book")}</th>
              <th scope="col" className="px-4 py-3 text-end font-semibold">{t("quantity")}</th>
              <th scope="col" className="px-4 py-3 text-end font-semibold">{t("price")}</th>
              <th scope="col" className="px-4 py-3 text-end font-semibold">{t("warehouseAfter")}</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((l, i) => {
              const nouveau = i === 0 || lignes[i - 1].transfertId !== l.transfertId;
              return (
                <tr key={l.id} className={nouveau && i > 0 ? "border-t-2 border-[#dfe5df]" : "border-t border-card-border"} data-ligne-transfert={l.id} data-transfert={l.transfertId}>
                  <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-page-muted" dir="ltr">{nouveau ? dateHeure(l.date) : ""}</td>
                  {avecBibliotheque && (
                    <td className="px-4 py-2.5">
                      {nouveau && <Link href={`/bibliotheques-associees/${l.bibliothequeId}`} className="font-medium text-[#17533a] no-underline hover:underline" data-bibliotheque-ligne={l.bibliothequeId}><bdi>{l.bibliotheque}</bdi></Link>}
                    </td>
                  )}
                  <td className="px-4 py-2.5">
                    <span className="font-medium text-page-fg" data-livre-ligne>{l.livre}</span>
                    <span className="ms-2 text-xs text-page-subtle">{tTypes(l.type)}</span>
                  </td>
                  <td className="px-4 py-2.5 text-end font-semibold tabular-nums" data-quantite-ligne={l.quantite}>{nombre(l.quantite)}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-end tabular-nums" data-prix-ligne={l.prixVente}>{formaterMontant(l.prixVente, locale)}</td>
                  <td className="px-4 py-2.5 text-end tabular-nums text-page-muted" data-stock-apres={l.stockEntrepotApres}>{nombre(l.stockEntrepotApres)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
