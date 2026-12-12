import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { BoutonSeuilsStock } from "@/components/livres/seuils-stock";
import { SEUILS_DEFAUT } from "@/lib/livres/seuils-types";
import { modifierSeuilsBibliotheque } from "../actions";
import { BRAND_NAME } from "@/i18n/brand";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { LivresPlusVendus } from "@/components/livres/livres-plus-vendus";
import { BibliothequeEntete } from "@/components/autres/bibliotheque-entete";
import { LivresBibliotheque } from "@/components/autres/livres-bibliotheque";
import { RepartitionVentes } from "@/components/autres/repartition-ventes";
import { SyntheseBibliotheque } from "@/components/autres/synthese-bibliotheque";
import { listerReglements } from "@/lib/livres/reglements";
import { joursDepuis } from "@/lib/livres/reglements-types";
import { ChampRecherche } from "@/components/livres/champ-recherche";
import { lireBibliothequeAutres, listerLivresBibliotheque, statistiquesBibliotheque } from "@/lib/livres/autres";
import { nomCorrespond, normaliserRecherche, RECHERCHE_LONGUEUR_MAX } from "@/lib/livres/recherche";
import { ETATS_STOCK, TYPES_LIVRE, aEtatStock, estEtatStock, type EtatStock, type TypeLivre } from "@/lib/livres/types";
import { lireSeuilsBibliotheque } from "@/lib/livres/seuils";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

/** URL de la page d'une bibliothèque avec ses filtres (type, stock, recherche), tous facultatifs. */
function cheminBibliotheque(id: number, type?: TypeLivre | null, recherche?: string, stock?: EtatStock | null): string {
  const params = new URLSearchParams();
  if (type) params.set("type", type);
  if (stock) params.set("stock", stock);
  if (recherche) params.set("q", recherche);
  const r = params.toString();
  return r ? `/bibliotheques/${id}?${r}` : `/bibliotheques/${id}`;
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const b = /^\d{1,15}$/.test(id) ? await lireBibliothequeAutres(Number(id)).catch(() => null) : null;
  const t = await getTranslations("nav");
  return { title: { absolute: `${b?.nom ?? t("otherLibraries")} · ${BRAND_NAME}` } };
}

/**
 * Page d'UNE bibliothèque des autres : informations, statistiques propres
 * (filtrées par son identifiant), graphiques, et ses livres.
 */
export default async function BibliothequePage({ params, searchParams }: Props) {
  const { id } = await params;
  const parametres = await searchParams;
  const type = typeof parametres.type === "string" && (TYPES_LIVRE as readonly string[]).includes(parametres.type) ? (parametres.type as TypeLivre) : null;
  const etatStock: EtatStock | null = estEtatStock(parametres.stock) ? parametres.stock : null;
  const recherche = typeof parametres.q === "string" ? parametres.q.replace(/\s+/g, " ").trim().slice(0, RECHERCHE_LONGUEUR_MAX) : "";
  if (!/^\d{1,15}$/.test(id)) notFound();
  let donnees;
  try {
    const bibliotheque = await lireBibliothequeAutres(Number(id));
    if (bibliotheque) {
      const livres = await listerLivresBibliotheque(bibliotheque.id);
      const [stats, reglements, configuration] = await Promise.all([statistiquesBibliotheque(bibliotheque.id, livres), listerReglements(bibliotheque.id), lireSeuilsBibliotheque(bibliotheque.id)]);
      donnees = { bibliotheque, livres, stats, reglements, configuration };
    }
  } catch (e) {
    console.error("Chargement d'une bibliothèque des autres :", e);
    return <ErreurChargement />;
  }
  if (!donnees) notFound();
  const { bibliotheque, livres, stats, reglements, configuration } = donnees;
  const { seuils } = configuration;
  const tl = await getTranslations("librairie");
  const tTypes = await getTranslations("common.bookTypes");
  const ta = await getTranslations("autres");
  const ts = await getTranslations("stockThresholds");

  // Mêmes filtres que « Mes livres » : recherche, type, état du stock (les statistiques restent sur tous les livres)
  const trouves = livres.filter((l) => nomCorrespond(l.nom, normaliserRecherche(recherche)));
  const parType = type ? trouves.filter((l) => l.type === type) : trouves;
  const parStock = etatStock ? trouves.filter((l) => aEtatStock(l, etatStock, seuils)) : trouves;
  const affiches = etatStock ? parType.filter((l) => aEtatStock(l, etatStock, seuils)) : parType;
  const filtres: { valeur: TypeLivre | null; libelle: string; nombre: number }[] = [
    { valeur: null, libelle: tl("books.all"), nombre: parStock.length },
    ...TYPES_LIVRE.map((v) => ({ valeur: v, libelle: tTypes(v), nombre: parStock.filter((l) => l.type === v).length })),
  ];
  const filtresStock = ETATS_STOCK.map((v) => ({ valeur: v, libelle: tl(`books.stockFilter.${v}`), nombre: parType.filter((l) => aEtatStock(l, v, seuils)).length }));
  const format = await getFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });

  return (
    <section className="space-y-6">
      <BibliothequeEntete bibliotheque={bibliotheque} />

      {/* Stock et finances de CETTE bibliothèque uniquement ; finances de la période en cours (depuis le dernier règlement) */}
      <SyntheseBibliotheque bibliothequeId={bibliotheque.id} nom={bibliotheque.nom} stats={stats} jours={joursDepuis(stats.periode.debut)} nombreReglements={reglements.length} />

      <div className="grid gap-4 lg:grid-cols-2">
        <LivresPlusVendus livres={stats.plusVendus} periode />
        <RepartitionVentes commission={stats.commission} bibliotheque={stats.montantBibliotheque} />
      </div>

      <LivresBibliotheque bibliothequeId={bibliotheque.id} commission={bibliotheque.commission} livres={affiches} tousLesLivres={livres} seuils={seuils}
        messageVide={recherche ? tl("books.noResults", { q: recherche }) : etatStock ? tl(`books.emptyStock.${etatStock}`) : type ? tl("books.emptyFiltered") : ta("noBooks")}
        filtres={
          <div className="card flex-row flex-wrap items-center gap-3 p-2.5 xl:flex-nowrap" data-filtres-bibliotheque>
            <nav aria-label={tl("books.filterLabel")} className="min-w-0 max-w-full">
              <ul className="m-0 inline-flex max-w-full list-none gap-1 overflow-x-auto p-0 scrollbar-none">
                {filtres.map((f) => {
                  const actif = f.valeur === type;
                  return (
                    <li key={f.valeur ?? "tous"}>
                      <Link href={cheminBibliotheque(bibliotheque.id, f.valeur, recherche, etatStock)} scroll={false} aria-current={actif ? "page" : undefined} data-filtre={f.valeur ?? "tous"}
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold no-underline transition-colors sm:gap-2 ${actif ? "bg-[#1b5e3b] text-white" : "text-page-muted hover:bg-[#f2f5f2] hover:text-page-fg"}`}>
                        {f.libelle}
                        <span className={`inline-flex min-w-6 justify-center rounded-full px-1.5 py-0.5 text-xs tabular-nums ${actif ? "bg-white/20" : "bg-[#eef2ee]"}`}>{nombre(f.nombre)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <nav aria-label={tl("books.stockFilterLabel")} className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
              <ul className="m-0 inline-flex max-w-full list-none gap-1 overflow-x-auto p-0 scrollbar-none">
                {filtresStock.map((f) => {
                  const actif = f.valeur === etatStock;
                  const couleurs = f.valeur === "rupture"
                    ? { actif: "bg-[#c2413a] text-white", pastille: "bg-[#fdecea] text-[#a3302a]" }
                    : { actif: "bg-[#f4b740] text-[#3d2a00]", pastille: "bg-[#fff4dc] text-[#7a5200]" };
                  return (
                    <li key={f.valeur}>
                      <Link href={cheminBibliotheque(bibliotheque.id, type, recherche, actif ? null : f.valeur)} scroll={false} aria-current={actif ? "page" : undefined} data-filtre-stock={f.valeur}
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold no-underline transition-colors sm:gap-2 ${actif ? couleurs.actif : "text-page-muted hover:bg-[#f2f5f2] hover:text-page-fg"}`}>
                        {f.libelle}
                        <span className={`inline-flex min-w-6 justify-center rounded-full px-1.5 py-0.5 text-xs tabular-nums ${actif ? "bg-white/25" : couleurs.pastille}`}>{nombre(f.nombre)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
            {/* Seuils de rupture et de stock faible PROPRES à CETTE bibliothèque */}
            <BoutonSeuilsStock espace={ts("spaces.partenaire", { name: `\u2068${bibliotheque.nom}\u2069` /* nom isolé : arabe et latin ne se mélangent pas */ })} seuils={seuils} defaut={SEUILS_DEFAUT.partenaire}
              modifiable={configuration.modifiable} enregistrer={modifierSeuilsBibliotheque.bind(null, bibliotheque.id)} />
            <ChampRecherche valeurInitiale={recherche} chemin={`/bibliotheques/${bibliotheque.id}`}
              parametres={{ ...(type ? { type } : {}), ...(etatStock ? { stock: etatStock } : {}) }}
              libelle={tl("books.searchLabel")} placeholder={tl("books.searchPlaceholder")} libelleEffacer={tl("books.searchClear")} />
          </div>
        } />
    </section>
  );
}
