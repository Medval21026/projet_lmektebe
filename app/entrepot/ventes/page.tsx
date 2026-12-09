import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ChevronDown, Download, FileText, Receipt } from "lucide-react";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { ActionsDocument } from "@/components/livres/vente-groupe/actions-document";
import { BoutonVenteGroupe } from "@/components/livres/vente-groupe/bouton-vente-groupe";
import { PageHeader } from "@/components/ui/page-header";
import { GenererPdfVente } from "@/components/entrepot/generer-pdf-vente";
import { Pagination } from "@/components/entrepot/pagination";
import { enregistrerPdfVenteGroupeEntrepot, vendreParGroupeEntrepot } from "@/app/entrepot/actions";
import { listerLivresEntrepot, listerVentesEntrepot } from "@/lib/livres/entrepot";
import { CHEMIN_PDF_ENTREPOT, lirePage, TAILLE_PAGE_ENTREPOT } from "@/lib/livres/entrepot-types";
import { nomFichierPdf } from "@/lib/livres/vente-groupe-types";
import { urlPdf, urlTelechargement } from "@/components/livres/vente-groupe/imprimer";
import { FUSEAU } from "@/lib/livres/rapports-types";
import { formaterMontant } from "@/lib/format/montant";

type Props = { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

export const generateMetadata = () => sectionMetadata("warehouseSales");

/**
 * Ventes de l'Entrepôt : la seule vente est la vente par groupe (un client,
 * plusieurs livres, un « Rapport de vente par groupe » PDF au nom du client,
 * créé et enregistré aussitôt), puis l'historique des ventes : client,
 * référence, date, total, détail et rapport (voir / télécharger).
 */
export default async function VentesEntrepotPage({ searchParams }: Props) {
  const parametres = await searchParams;
  const page = lirePage(parametres.page);

  let donnees;
  try {
    const [livres, historique] = await Promise.all([listerLivresEntrepot(), listerVentesEntrepot(page)]);
    donnees = { livres, historique };
  } catch (e) {
    console.error("Chargement des ventes de l'entrepôt :", e);
    return <ErreurChargement />;
  }
  const { livres, historique } = donnees;

  const t = await getTranslations("entrepot.sales");
  const tn = await getTranslations("nav");
  const tp = await getTranslations("pages");
  const tTypes = await getTranslations("common.bookTypes");
  const format = await getFormatter();
  const locale = await getLocale();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => formaterMontant(n, locale);
  const date = (iso: string) => format.dateTime(new Date(iso), { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: FUSEAU, numberingSystem: "latn" });

  return (
    <section className="space-y-6" data-espace="entrepot">
      <PageHeader titre={tn("warehouseSales")} description={tp("warehouseSales")}
        actions={
          <BoutonVenteGroupe compact livres={livres.map((l) => ({ id: l.id, nom: l.nom, prixVente: l.prixVente, stock: l.stock }))}
            vendre={vendreParGroupeEntrepot} enregistrerPdf={enregistrerPdfVenteGroupeEntrepot}
            cheminPdf={CHEMIN_PDF_ENTREPOT} textePdfEnregistre={t("pdfSaved")} modeleDocument="rapport" />
        } />

      <section className="card" aria-labelledby="historique-ventes-titre">
        <div className="card-body space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="historique-ventes-titre" className="m-0 text-lg font-bold text-page-fg">{t("history")}</h2>
            <span className="text-sm text-page-muted" data-nombre-ventes={historique.total}>{t("results", { n: historique.total, formatted: nombre(historique.total) })}</span>
          </div>

          {historique.ventes.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-card-border px-4 py-12 text-center" data-aucune-vente>
              <Receipt className="size-9 text-page-subtle" aria-hidden="true" />
              <p className="m-0 text-sm text-page-muted">{t("empty")}</p>
            </div>
          ) : (
            <ul className="m-0 list-none space-y-2 p-0" data-liste-ventes>
              {historique.ventes.map((v) => {
                const g = v.groupe;
                return (
                  <li key={v.id} className="rounded-xl border border-card-border bg-white" data-vente={v.id}>
                    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#e8f1eb] text-[#1b5e3b]"><FileText className="size-5" aria-hidden="true" /></span>
                      <div className="min-w-0 flex-1">
                        <p className="m-0 truncate font-semibold text-page-fg" data-client-vente>
                          {g ? <bdi>{g.nomClient}</bdi> : <span className="text-page-muted">{t("noClient")}</span>}
                          {g?.telephone && <span className="ms-2 text-sm font-normal text-page-muted" dir="ltr">{g.telephone}</span>}
                        </p>
                        <p className="m-0 mt-0.5 flex flex-wrap gap-x-3 text-xs text-page-muted">
                          {g && <span dir="ltr" data-reference-vente>{g.reference}</span>}
                          <span className="tabular-nums" dir="ltr" data-date-vente>{date(v.date)}</span>
                          <span>{t("summary", { books: v.lignes.length, copies: v.quantite })}</span>
                        </p>
                      </div>
                      <span className="text-base font-bold text-[#17533a] tabular-nums" data-total-vente>{montant(v.total)}</span>
                      {g && (g.aPdf
                        ? <ActionsDocument id={g.id} nom={nomFichierPdf(g.nomClient)} base={CHEMIN_PDF_ENTREPOT} />
                        : <GenererPdfVente enregistrerPdf={enregistrerPdfVenteGroupeEntrepot} vente={{
                            id: g.id, reference: g.reference, date: v.date, nomClient: g.nomClient, telephone: g.telephone, total: v.total,
                            lignes: v.lignes.map((l) => ({ livreId: l.livreId, nom: l.nom, type: l.type, quantite: l.quantite, prixUnitaire: l.prixUnitaire, total: l.total })),
                          }} />)}
                    </div>
                    <details className="group border-t border-card-border">
                      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2 text-sm font-medium text-page-muted hover:bg-[#f7f9f7] [&::-webkit-details-marker]:hidden">
                        {t("detailCaption", { id: g?.reference ?? `#${v.id}` })}
                        <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
                      </summary>
                      <div className="overflow-x-auto px-4 pb-3">
                        <table className="w-full min-w-[32rem] text-sm" data-detail-vente>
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
                        {/* Rapport de la vente : celui enregistré au moment de la vente (prix de la vente, jamais les prix actuels) */}
                        {g?.aPdf && (
                          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#eef2ee] pt-3" data-rapport-vente={g.id}>
                            <span className="me-auto flex items-center gap-1.5 text-sm font-medium text-page-fg">
                              <FileText className="size-4 text-[#1b5e3b]" aria-hidden="true" />{t("reportOf", { ref: g.reference })}
                            </span>
                            <a href={urlPdf(g.id, CHEMIN_PDF_ENTREPOT)} target="_blank" rel="noopener" className="btn btn-outline-primary btn-sm inline-flex items-center gap-1.5" data-voir-rapport>
                              <FileText className="size-4" aria-hidden="true" />{t("viewReport")}
                            </a>
                            <a href={urlTelechargement(g.id, CHEMIN_PDF_ENTREPOT)} className="btn btn-outline-secondary btn-sm inline-flex items-center gap-1.5" data-telecharger-rapport>
                              <Download className="size-4" aria-hidden="true" />{t("downloadReport")}
                            </a>
                          </div>
                        )}
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}

          <Pagination chemin="/entrepot/ventes" page={page} total={historique.total} parPage={TAILLE_PAGE_ENTREPOT} />
        </div>
      </section>
    </section>
  );
}
