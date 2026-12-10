import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { FileText, History } from "lucide-react";
import { formaterMontant } from "@/lib/format/montant";
import { dateHeureTransfert, syntheseTransfert, type TransfertAssocie } from "@/lib/livres/associees-types";
import { EtatVide } from "@/components/ui/etat-vide";
import { ActionsPdfTransfert } from "./pdf-transfert";

type Props = {
  transferts: TransfertAssocie[];
  bibliotheque: { nom: string; telephone: string | null };
  messageVide: string;
};

/**
 * Historique des transferts d'UNE bibliothèque (Entrepôt -> bibliothèque), comme
 * l'historique des règlements de Rapports > Bibliothèques : un PDF par transfert,
 * nommé par sa date et heure de création, avec le nombre de livres et
 * d'exemplaires et le total. Le détail (chaque livre, sa quantité, son prix et
 * son total, nom et téléphone de la bibliothèque) est dans le PDF : ouvrir,
 * télécharger, imprimer. Lecture seule ; aucune vente.
 */
export async function TableauTransferts({ transferts, bibliotheque, messageVide }: Props) {
  const t = await getTranslations("associees.history");
  const format = await getFormatter();
  const locale = await getLocale();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);

  if (transferts.length === 0) return <EtatVide icone={History} message={messageVide} data-transferts-vide />;

  return (
    <ul className="card m-0 list-none space-y-2.5 p-4" aria-label={t("title")} data-transferts>
      {transferts.map((tr) => {
        const s = syntheseTransfert(tr.lignes);
        return (
          <li key={tr.id} data-transfert={tr.id} data-total-transfert={s.total} data-exemplaires-transfert={s.exemplaires}
            className="grid grid-cols-1 items-center gap-x-5 gap-y-3 rounded-xl border border-card-border bg-white p-3.5 lg:grid-cols-[minmax(0,1fr)_auto_auto]">
            {/* Fichier PDF : nommé par la date de création, livres et exemplaires */}
            <div className="flex min-w-0 items-center gap-3">
              <span className="relative flex size-11 shrink-0 items-center justify-center rounded-lg border border-card-border bg-[#fdf3f2]" aria-hidden="true">
                <FileText className="size-5 text-[#b23b31]/40" />
                <span className="absolute bottom-1 rounded bg-[#b23b31] px-1 text-[0.6rem] font-bold leading-4 text-white">PDF</span>
              </span>
              <div className="min-w-0">
                <h2 className="m-0 text-[0.95rem] font-bold tabular-nums text-page-fg"><bdi dir="ltr" data-date-transfert>{dateHeureTransfert(tr.date)}</bdi></h2>
                <p className="m-0 flex flex-wrap gap-x-2 text-xs text-page-muted">
                  <span>{t("books", { n: s.livres, formatted: nombre(s.livres) })}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t("copies", { n: s.exemplaires, formatted: nombre(s.exemplaires) })}</span>
                </p>
              </div>
            </div>

            {/* Total du transfert */}
            <div className="lg:text-end">
              <p className="m-0 text-xs text-page-muted">{t("transferTotal")}</p>
              <p className="m-0 whitespace-nowrap text-lg font-bold tabular-nums text-[#17533a]" data-total>{montant(s.total)}</p>
            </div>

            <ActionsPdfTransfert transfert={tr} bibliotheque={bibliotheque} />
          </li>
        );
      })}
    </ul>
  );
}
