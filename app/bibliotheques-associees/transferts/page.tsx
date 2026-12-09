import { getTranslations } from "next-intl/server";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/entrepot/pagination";
import { TableauTransferts } from "@/components/associees/tableau-transferts";
import { listerTransferts } from "@/lib/livres/associees";
import { TAILLE_PAGE_TRANSFERTS, type LigneTransfert } from "@/lib/livres/associees-types";
import { lirePage } from "@/lib/livres/entrepot-types";

type Props = { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

export const generateMetadata = () => sectionMetadata("associatedTransfers");

/** Vue générale : transferts de toutes les bibliothèques associées (plus récents d'abord). */
export default async function TousTransfertsPage({ searchParams }: Props) {
  const page = lirePage((await searchParams).page);
  let donnees: { lignes: LigneTransfert[]; total: number };
  try {
    donnees = await listerTransferts({ page });
  } catch (e) {
    console.error("Chargement des transferts des bibliothèques associées :", e);
    return <ErreurChargement />;
  }
  const tn = await getTranslations("nav");
  const tp = await getTranslations("pages");
  const t = await getTranslations("associees");
  return (
    <section className="space-y-6" data-page="transferts-associees">
      <PageHeader titre={tn("associatedTransfers")} description={tp("associatedTransfers")} />
      <TableauTransferts lignes={donnees.lignes} avecBibliotheque messageVide={t("history.emptyAll")} />
      <Pagination chemin="/bibliotheques-associees/transferts" page={page} total={donnees.total} parPage={TAILLE_PAGE_TRANSFERTS} />
    </section>
  );
}
