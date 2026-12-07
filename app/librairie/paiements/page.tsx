import { getTranslations } from "next-intl/server";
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

  if (documents.length === 0) {
    return (
      <div className="card">
        <div className="card-body flex flex-col items-center gap-2 py-14 text-center" data-historique-vide>
          <FileText className="size-8 text-page-subtle" aria-hidden="true" />
          <p className="m-0 text-sm text-page-muted">{t("empty")}</p>
        </div>
      </div>
    );
  }

  return (
    <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3" aria-label={t("listLabel")} data-documents>
      {documents.map((d) => (
        <li key={d.id} className="card flex-row items-center gap-3 px-3 py-3" data-document={d.id}>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#fdecea] text-[#c2413a]">
            <FileText className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 truncate text-sm font-semibold text-page-fg" title={nomFichierPdf(d.nomClient)} data-nom-document>
            <bdi>{nomFichierPdf(d.nomClient)}</bdi>
          </div>
          <ActionsDocument id={d.id} nom={nomFichierPdf(d.nomClient)} retirer={retirerDocumentVenteGroupe} />
        </li>
      ))}
    </ul>
  );
}
