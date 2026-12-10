import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { BRAND_NAME } from "@/i18n/brand";
import { DefinirFilAriane } from "@/components/layout/fil-ariane";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/entrepot/pagination";
import { TableauTransferts } from "@/components/associees/tableau-transferts";
import { lireBibliothequeAssociee, listerTransfertsBibliotheque } from "@/lib/livres/associees";
import { TAILLE_PAGE_TRANSFERTS } from "@/lib/livres/associees-types";
import { lirePage } from "@/lib/livres/entrepot-types";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const b = /^\d{1,15}$/.test(id) ? await lireBibliothequeAssociee(Number(id)).catch(() => null) : null;
  const t = await getTranslations("associees");
  return { title: { absolute: `${t("history.title")}${b ? ` · ${b.nom}` : ""} · ${BRAND_NAME}` } };
}

/** Historique des transferts d'UNE bibliothèque associée (plus récents d'abord), chacun avec son bon PDF. */
export default async function TransfertsAssocieePage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!/^\d{1,15}$/.test(id)) notFound();
  const page = lirePage((await searchParams).page);
  let donnees;
  try {
    const bibliotheque = await lireBibliothequeAssociee(Number(id));
    if (bibliotheque) donnees = { bibliotheque, ...(await listerTransfertsBibliotheque(bibliotheque, page)) };
  } catch (e) {
    console.error("Chargement des transferts d'une bibliothèque associée :", e);
    return <ErreurChargement />;
  }
  if (!donnees) notFound();
  const { bibliotheque, transferts, total } = donnees;
  const t = await getTranslations("associees");
  return (
    <section className="space-y-6" data-page="transferts-associee">
      <DefinirFilAriane libelle={bibliotheque.nom} />
      <PageHeader titre={t("history.title")} description={t("history.libraryDescription", { name: bibliotheque.nom })}
        avant={
          <Link href={`/bibliotheques-associees/${bibliotheque.id}`} className="inline-flex items-center gap-1.5 text-sm text-page-muted no-underline hover:text-page-fg" data-retour>
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" /><bdi>{bibliotheque.nom}</bdi>
          </Link>
        } />
      <TableauTransferts transferts={transferts} bibliotheque={bibliotheque} messageVide={t("history.emptyLibrary")} />
      <Pagination chemin={`/bibliotheques-associees/${bibliotheque.id}/transferts`} page={page} total={total} parPage={TAILLE_PAGE_TRANSFERTS} />
    </section>
  );
}
