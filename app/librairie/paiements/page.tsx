import { getFormatter, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { EtatVide } from "@/components/ui/etat-vide";
import { FileText } from "lucide-react";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { ActionsDocument } from "@/components/livres/vente-groupe/actions-document";
import { listerDocumentsVentesGroupe } from "@/lib/livres/vente-groupe";
import { retirerDocumentVenteGroupe } from "./actions";
import { nomFichierPdf, type DocumentVenteGroupe } from "@/lib/livres/vente-groupe-types";

export const generateMetadata = () => sectionMetadata("payments");

/**
 * Historique des paiements de Ma librairie : uniquement les PDF des ventes par groupe,
 * nommés d'après le client (« Ahmed Mohamed.pdf »), à consulter, télécharger, imprimer ou retirer (x).
 */
export default async function PaiementsPage() {
  let documents: DocumentVenteGroupe[];
  try {
    documents = await listerDocumentsVentesGroupe();
  } catch (e) {
    console.error("Chargement de l'historique des paiements :", e);
    return <ErreurChargement />;
  }
  const t = await getTranslations("payments");
  const tn = await getTranslations("nav");
  const tp = await getTranslations("pages");
  const format = await getFormatter();
  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nouakchott", numberingSystem: "latn" });

  return (
    <section className="space-y-6">
      <PageHeader titre={tn("payments")} description={tp("payments")} />

      {documents.length === 0 ? (
        <EtatVide icone={FileText} message={t("empty")} data-historique-vide />
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="m-0 text-lg font-bold text-page-fg">{t("listLabel")}</h2>
            <span className="text-sm text-page-muted">{t("count", { n: documents.length, formatted: format.number(documents.length, { numberingSystem: "latn" }) })}</span>
          </div>
          <div className="card overflow-hidden">
            {/* En-têtes de colonnes (ordinateur) */}
            <div className="hidden grid-cols-[minmax(0,1fr)_12rem_auto] gap-4 border-b border-card-border bg-[#f6f8f6] px-5 py-3 text-sm font-semibold text-page-muted md:grid" aria-hidden="true">
              <span>{t("colDocument")}</span><span>{t("colDate")}</span><span className="w-[11.5rem] text-end">{t("colActions")}</span>
            </div>
            <ul className="m-0 list-none divide-y divide-card-border p-0" aria-label={t("listLabel")} data-documents>
              {documents.map((d) => (
                <li key={d.id} className="grid grid-cols-1 items-center sm:grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 px-4 py-3.5 md:grid-cols-[minmax(0,1fr)_12rem_auto] md:px-5" data-document={d.id}>
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#fbe9e7] text-[#b23b31]">
                      <FileText className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[0.95rem] font-bold text-page-fg" title={nomFichierPdf(d.nomClient)} data-nom-document>
                        <bdi>{nomFichierPdf(d.nomClient)}</bdi>
                      </div>
                      <div className="truncate text-xs text-page-muted"><bdi dir="ltr">{d.reference}</bdi><span className="md:hidden"> · {date(d.date)}</span></div>
                    </div>
                  </div>
                  <span className="hidden text-sm text-page-muted md:block">{date(d.date)}</span>
                  <ActionsDocument id={d.id} nom={nomFichierPdf(d.nomClient)} retirer={retirerDocumentVenteGroupe} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
