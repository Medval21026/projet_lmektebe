import { getFormatter, getTranslations } from "next-intl/server";
import { FileChartColumn } from "lucide-react";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { ActionsRapport } from "@/components/livres/rapports/actions-rapport";
import { GenerateurRapport } from "@/components/livres/rapports/generateur-rapport";
import { listerRapports } from "@/lib/livres/rapports";
import { FUSEAU, nomFichierRapport, type DocumentRapport } from "@/lib/livres/rapports-types";
import { enregistrerRapportVentes, preparerEnvoiRapportVentes, preparerRapportVentes, supprimerRapportVentes } from "./actions";

export const generateMetadata = () => sectionMetadata("reports");

/**
 * Rapports de Ma librairie : génération d'un rapport PDF pour un mois ou une
 * période, et liste des rapports déjà générés (« 2026-11-01 - 2026-11-30.pdf »),
 * conservés d'un mois à l'autre, supprimables (x). Les ventes ne sont jamais remises à zéro.
 */
export default async function RapportsPage() {
  let rapports: DocumentRapport[];
  try {
    rapports = await listerRapports();
  } catch (e) {
    console.error("Chargement des rapports :", e);
    return <ErreurChargement />;
  }
  const t = await getTranslations("reports");
  const format = await getFormatter();
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", minimumFractionDigits: 0, maximumFractionDigits: 2, numberingSystem: "latn" });
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });

  return (
    <div className="space-y-6">
      <GenerateurRapport preparer={preparerRapportVentes} preparerEnvoi={preparerEnvoiRapportVentes} enregistrer={enregistrerRapportVentes} />

      <section aria-labelledby="rapports-titre" className="space-y-3">
        <h2 id="rapports-titre" className="m-0 text-base font-semibold text-page-fg">{t("listTitle")}</h2>
        {rapports.length === 0 ? (
          <div className="card">
            <div className="card-body flex flex-col items-center gap-2 py-12 text-center" data-rapports-vide>
              <FileChartColumn className="size-8 text-page-subtle" aria-hidden="true" />
              <p className="m-0 text-sm text-page-muted">{t("empty")}</p>
            </div>
          </div>
        ) : (
          <ul className="m-0 grid list-none gap-3 p-0 lg:grid-cols-2" aria-label={t("listTitle")} data-rapports>
            {rapports.map((r) => {
              const nom = nomFichierRapport(r.debut, r.fin);
              return (
                <li key={r.id} className="card flex-row items-center gap-3 px-3 py-3" data-rapport={r.id}>
                  <span className="hidden size-10 shrink-0 items-center justify-center rounded-lg bg-[#e8f5ee] text-[#1d6b43] sm:flex">
                    <FileChartColumn className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    {/* Nom complet, sur une ligne, jamais tronqué (l'icône est masquée sur téléphone pour lui laisser la place) */}
                    <div className="text-sm font-semibold whitespace-nowrap text-page-fg" data-nom-rapport>
                      <bdi dir="ltr">{nom}</bdi>
                    </div>
                    <div className="truncate text-xs text-page-muted" data-infos-rapport>
                      {montant(r.chiffreAffaires)} · {t("booksCount", { n: r.quantite, formatted: nombre(r.quantite) })}
                    </div>
                    <div className="truncate text-xs text-page-subtle">
                      {t("generatedOn", { date: format.dateTime(new Date(r.dateGeneration), { dateStyle: "medium", timeStyle: "short", timeZone: FUSEAU, numberingSystem: "latn" }) })}
                    </div>
                  </div>
                  <ActionsRapport id={r.id} nom={nom} supprimer={supprimerRapportVentes} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
