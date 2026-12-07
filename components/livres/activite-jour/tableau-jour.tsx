"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Banknote, BookOpen, Receipt, RefreshCw, ShoppingCart } from "lucide-react";
import { StatCard } from "@/components/livres/stat-card";
import type { TableauJour } from "@/lib/livres/activite-jour-types";
import { Anneau, AucuneDonnee, BarresClassees, CarteGraphique, ColonnesHeures, COULEURS, Legende, TableauDonnees } from "./graphiques";

const LIVRES_INITIAUX = 8;

/**
 * Activité du jour de Ma librairie : 4 indicateurs, puis les graphiques (ventes par
 * heure, répartition par type, livres les plus vendus, évolution des opérations).
 * « Actualiser » relance le rendu serveur ; pendant le chargement, les graphiques
 * gardent leur affichage, atténué.
 */
export function TableauJourVue({ tableau, dateTexte, heureMaj }: { tableau: TableauJour; dateTexte: string; heureMaj: string }) {
  const t = useTranslations("today");
  const format = useFormatter();
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [tousLesLivres, setTousLesLivres] = useState(false);

  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", minimumFractionDigits: 0, maximumFractionDigits: 2, numberingSystem: "latn" });
  const compact = (n: number) => format.number(n, { notation: "compact", maximumFractionDigits: 1, numberingSystem: "latn" });
  const part = (p: number) => format.number(p, { style: "percent", maximumFractionDigits: 1, numberingSystem: "latn" });
  const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
  const plage = (h: number) => `${hh(h)} – ${hh((h + 1) % 24)}`;

  const { indicateurs: k, heures, parType, livres } = tableau;

  // Heures affichées : 08:00 → 20:00 au minimum, élargies aux heures actives
  const actives = heures.filter((h) => h.ventes > 0 || h.achats > 0).map((h) => h.heure);
  const debut = Math.min(8, ...actives), fin = Math.max(20, ...actives);
  const fenetre = heures.filter((h) => h.heure >= debut && h.heure <= fin);
  const listeHeures = fenetre.map((h) => h.heure);
  const libelleType = { normale: t("types.normale"), groupe: t("types.groupe"), client: t("types.client") };
  const livresAffiches = tousLesLivres ? livres : livres.slice(0, LIVRES_INITIAUX);
  const aucuneVente = k.transactions === 0;
  const aucuneOperation = k.transactions === 0 && k.nombreAchats === 0;

  return (
    <section className="space-y-5" data-tableau-jour>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Le titre « Aujourd'hui » est celui de la page (en-tête) */}
        <p className="m-0 text-sm text-page-muted" data-date-jour>
          <span className="font-medium text-page-fg">{dateTexte}</span> · {t("updatedAt", { time: heureMaj })}
        </p>
        <button type="button" className="btn btn-outline-secondary btn-sm inline-flex shrink-0 items-center gap-2"
          onClick={() => demarrer(() => router.refresh())} disabled={enCours} aria-busy={enCours || undefined} data-actualiser>
          <RefreshCw className={`size-4 ${enCours ? "animate-spin" : ""}`} aria-hidden="true" />
          {enCours ? t("refreshing") : t("refresh")}
        </button>
      </div>

      <div className={`space-y-5 transition-opacity ${enCours ? "opacity-60" : ""}`}>
        {/* Résumé : 4 indicateurs qui complètent les graphiques */}
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4" data-indicateurs>
          <div data-indicateur="chiffre-affaires">
            <StatCard compact icon={Banknote} tone="green" value={montant(k.chiffreAffaires)} label={t("kpi.revenue")} hint={t("kpi.revenueHint")} />
          </div>
          <div data-indicateur="transactions">
            <StatCard compact icon={Receipt} tone="green" value={nombre(k.transactions)} label={t("kpi.transactions")} hint={t("kpi.transactionsHint")} />
          </div>
          <div data-indicateur="livres-vendus">
            <StatCard compact icon={BookOpen} tone="green" value={nombre(k.livresVendus)} label={t("kpi.booksSold")} hint={t("kpi.copies")} />
          </div>
          <div data-indicateur="achats">
            <StatCard compact icon={ShoppingCart} tone="slate" value={montant(k.totalAchats)} label={t("kpi.purchases")}
              hint={t("kpi.purchasesHint", { count: k.nombreAchats, n: nombre(k.nombreAchats), copies: nombre(k.livresAchetes) })} />
          </div>
        </div>

        {aucuneOperation && (
          <p className="m-0 rounded-lg border border-card-border bg-white px-4 py-3 text-sm text-page-muted" role="status" data-aucune-activite>{t("empty")}</p>
        )}

        <div className="grid gap-5 lg:grid-cols-2">
          {/* 1. Ventes par heure */}
          <CarteGraphique id="ventes-heure" className="lg:col-span-2" titre={t("charts.byHour.title")} sousTitre={t("charts.byHour.subtitle")}>
            {aucuneVente ? <AucuneDonnee texte={t("charts.noSales")} /> : (
              <>
                <ColonnesHeures id="ventes-heure" heures={listeHeures} etiquetteMax formatAxe={compact} libelleHeure={plage} hauteur={200}
                  series={[{ cle: "montant", libelle: t("charts.byHour.series"), couleur: COULEURS.ventes, valeurs: fenetre.map((h) => h.montantVentes), format: montant }]} />
                <TableauDonnees entetes={[t("charts.hour"), t("charts.byHour.series"), t("charts.salesCount")]}
                  lignes={fenetre.filter((h) => h.ventes > 0).map((h) => [plage(h.heure), montant(h.montantVentes), nombre(h.ventes)])} />
              </>
            )}
          </CarteGraphique>

          {/* 2. Répartition des ventes par type */}
          <CarteGraphique id="ventes-type" titre={t("charts.byType.title")} sousTitre={t("charts.byType.subtitle")}>
            {aucuneVente ? <AucuneDonnee texte={t("charts.noSales")} /> : (
              <Anneau id="ventes-type" total={k.chiffreAffaires} libelleTotal={t("charts.byType.total")} formatMontant={montant} formatPart={part}
                parts={parType.map((p) => ({ cle: p.type, libelle: libelleType[p.type], couleur: COULEURS[p.type], valeur: p.montant,
                  detail: t("charts.byType.sales", { count: p.ventes, n: nombre(p.ventes) }) }))} />
            )}
          </CarteGraphique>

          {/* 3. Livres les plus vendus */}
          <CarteGraphique id="livres-vendus" titre={t("charts.topBooks.title")} sousTitre={t("charts.topBooks.subtitle")}>
            {livres.length === 0 ? <AucuneDonnee texte={t("charts.noSales")} /> : (
              <>
                <BarresClassees id="livres-vendus" couleur={COULEURS.ventes} formatValeur={nombre}
                  elements={livresAffiches.map((l) => ({ nom: l.nom, valeur: l.quantite }))}
                  infobulle={(i) => [
                    { libelle: t("charts.topBooks.copies"), valeur: nombre(livresAffiches[i].quantite) },
                    { libelle: t("charts.topBooks.amount"), valeur: montant(livresAffiches[i].montant) },
                  ]} />
                {livres.length > LIVRES_INITIAUX && (
                  <button type="button" className="self-start text-sm font-medium text-[#1d6b43] hover:underline" onClick={() => setTousLesLivres(!tousLesLivres)} data-tous-les-livres>
                    {tousLesLivres ? t("charts.topBooks.showLess") : t("charts.topBooks.showAll", { n: nombre(livres.length) })}
                  </button>
                )}
              </>
            )}
          </CarteGraphique>

          {/* 4. Évolution des opérations : deux petits graphiques (nombres d'opérations / quantités de livres), une légende */}
          <CarteGraphique id="operations" className="lg:col-span-2" titre={t("charts.operations.title")} sousTitre={t("charts.operations.subtitle")}
            legende={<Legende series={[{ cle: "ventes", libelle: t("charts.operations.sales"), couleur: COULEURS.ventes }, { cle: "achats", libelle: t("charts.operations.purchases"), couleur: COULEURS.achats }]} />}>
            {aucuneOperation ? <AucuneDonnee texte={t("charts.noOperations")} /> : (
              <>
                <div className="grid gap-6 md:grid-cols-2">
                  <div>
                    <h3 className="m-0 mb-2 text-sm font-medium text-page-muted">{t("charts.operations.count")}</h3>
                    <ColonnesHeures id="operations-nombre" heures={listeHeures} formatAxe={nombre} libelleHeure={plage} hauteur={150}
                      series={[
                        { cle: "ventes", libelle: t("charts.operations.salesCount"), couleur: COULEURS.ventes, valeurs: fenetre.map((h) => h.ventes), format: nombre },
                        { cle: "achats", libelle: t("charts.operations.purchasesCount"), couleur: COULEURS.achats, valeurs: fenetre.map((h) => h.achats), format: nombre },
                      ]} />
                  </div>
                  <div>
                    <h3 className="m-0 mb-2 text-sm font-medium text-page-muted">{t("charts.operations.books")}</h3>
                    <ColonnesHeures id="operations-livres" heures={listeHeures} formatAxe={nombre} libelleHeure={plage} hauteur={150}
                      series={[
                        { cle: "vendus", libelle: t("charts.operations.booksSold"), couleur: COULEURS.ventes, valeurs: fenetre.map((h) => h.livresVendus), format: nombre },
                        { cle: "achetes", libelle: t("charts.operations.booksBought"), couleur: COULEURS.achats, valeurs: fenetre.map((h) => h.livresAchetes), format: nombre },
                      ]} />
                  </div>
                </div>
                <TableauDonnees
                  entetes={[t("charts.hour"), t("charts.operations.salesCount"), t("charts.operations.purchasesCount"), t("charts.operations.booksSold"), t("charts.operations.booksBought")]}
                  lignes={fenetre.filter((h) => h.ventes > 0 || h.achats > 0).map((h) => [plage(h.heure), nombre(h.ventes), nombre(h.achats), nombre(h.livresVendus), nombre(h.livresAchetes)])} />
              </>
            )}
          </CarteGraphique>
        </div>
      </div>
    </section>
  );
}
