import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { BookOpen, Coins, Layers, ShoppingBag } from "lucide-react";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { LivresManager } from "@/components/livres/livres-manager";
import { StatCard } from "@/components/livres/stat-card";
import { cheminLivres } from "@/components/livres/chemins";
import { ChampRecherche } from "@/components/livres/champ-recherche";
import { listerLivresLibrairie, ventesParLivreLibrairie } from "@/lib/livres/librairie";
import { calculerStatistiques } from "@/lib/livres/statistiques";
import { nomCorrespond, normaliserRecherche, RECHERCHE_LONGUEUR_MAX } from "@/lib/livres/recherche";
import { ETATS_STOCK, PROPRIETES_LIVRE, TYPES_LIVRE, aEtatStock, estEtatStock, estPropriete, type EtatStock, type Livre, type ProprieteLivre, type TypeLivre } from "@/lib/livres/types";

type Props = { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

/** Type demandé dans l'URL (?type=petit) ; toute autre valeur = tous les types. */
function lireType(brut: string | string[] | undefined): TypeLivre | null {
  return typeof brut === "string" && (TYPES_LIVRE as readonly string[]).includes(brut) ? (brut as TypeLivre) : null;
}

/** Section demandée dans l'URL (?propriete=achete) ; par défaut (ou valeur inconnue) : « Mes livres ». */
function lirePropriete(brut: string | string[] | undefined): ProprieteLivre {
  return estPropriete(brut) ? brut : "personnel";
}

/** Un livre sans propriété précisée est rangé dans « Mes livres ». */
const dansSection = (l: Livre, section: ProprieteLivre) => (l.propriete ?? "personnel") === section;

/** Recherche par nom (?q=), nettoyée et bornée. */
function lireRecherche(brut: string | string[] | undefined): string {
  return typeof brut === "string" ? brut.replace(/\s+/g, " ").trim().slice(0, RECHERCHE_LONGUEUR_MAX) : "";
}

export const generateMetadata = () => sectionMetadata("myBooks");

/**
 * « Mes livres » : deux sections par propriété (Mes livres / Les livres de commerce),
 * statistiques des livres affichés, filtre par type et livres de ma librairie.
 */
export default async function MesLivresPage({ searchParams }: Props) {
  const parametres = await searchParams;
  const type = lireType(parametres.type);
  const propriete = lirePropriete(parametres.propriete);
  const recherche = lireRecherche(parametres.q);
  const etatStock: EtatStock | null = estEtatStock(parametres.stock) ? parametres.stock : null;

  let donnees;
  try {
    const [livres, ventes] = await Promise.all([listerLivresLibrairie(), ventesParLivreLibrairie()]);
    donnees = { livres, ventes };
  } catch (e) {
    console.error("Chargement de « Mes livres » :", e);
    return <ErreurChargement />;
  }
  const { livres, ventes } = donnees;

  const t = await getTranslations("librairie");
  const tTypes = await getTranslations("common.bookTypes");
  const format = await getFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const montant = (n: number) => format.number(n, { style: "currency", currency: "MRU", maximumFractionDigits: 0, numberingSystem: "latn" });

  // Recherche par nom, puis section (propriété), puis type et état du stock ; les livres sans propriété
  // sont dans « Mes livres ». Les compteurs suivent la recherche ; ceux des types suivent le filtre de stock
  // et ceux du stock suivent le type, pour que chaque nombre corresponde au résultat d'un clic.
  const rechercheNormalisee = normaliserRecherche(recherche);
  const trouves = livres.filter((l) => nomCorrespond(l.nom, rechercheNormalisee));
  const section = trouves.filter((l) => dansSection(l, propriete));
  const parType = type ? section.filter((l) => l.type === type) : section;
  const parStock = etatStock ? section.filter((l) => aEtatStock(l.stock, etatStock)) : section;
  const affiches = etatStock ? parType.filter((l) => aEtatStock(l.stock, etatStock)) : parType;
  // Statistiques des livres affichés
  const stats = calculerStatistiques(affiches, ventes);
  const sections = PROPRIETES_LIVRE.map((v) => ({ valeur: v, libelle: t(`ownership.${v}`), nombre: trouves.filter((l) => dansSection(l, v)).length }));
  const filtres: { valeur: TypeLivre | null; libelle: string; nombre: number }[] = [
    { valeur: null, libelle: t("books.all"), nombre: parStock.length },
    ...TYPES_LIVRE.map((v) => ({ valeur: v, libelle: tTypes(v), nombre: parStock.filter((l) => l.type === v).length })),
  ];
  const filtresStock = ETATS_STOCK.map((v) => ({ valeur: v, libelle: t(`books.stockFilter.${v}`), nombre: parType.filter((l) => aEtatStock(l.stock, v)).length }));
  const indiceLivres = [
    t("stats.booksHintSection", { section: t(`ownership.${propriete}`) }),
    type && t("stats.booksHintType", { type: tTypes(type) }),
    etatStock && t(`books.stockFilter.${etatStock}`),
  ].filter(Boolean).join(" · ");

  return (
    <LivresManager
      typeParDefaut={type ?? undefined}
      proprieteParDefaut={propriete}
      livres={affiches}
      messageVide={recherche ? t("books.noResults", { q: recherche }) : etatStock ? t(`books.emptyStock.${etatStock}`) : type ? t("books.emptyFiltered") : t("books.emptyOwnership")}
      entete={
        <>
          <h2 className="m-0 text-xl font-semibold text-page-fg">{t("books.title")}</h2>
          <p className="m-0 mt-1 text-sm text-page-muted">{t("books.intro")}</p>
        </>
      }
    >
      {/* Sections par propriété : onglets (URL partageable ; le filtre par type est réinitialisé) */}
      <nav aria-label={t("books.ownershipLabel")} className="border-b border-card-border">
        <ul className="-mb-px m-0 flex list-none gap-1 overflow-x-auto p-0">
          {sections.map((s) => {
            const actif = s.valeur === propriete;
            return (
              <li key={s.valeur}>
                <Link
                  href={cheminLivres(null, s.valeur, recherche)}
                  scroll={false}
                  aria-current={actif ? "page" : undefined}
                  data-section={s.valeur}
                  className={`inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium no-underline transition-colors ${
                    actif ? "border-[#22804f] text-[#1d6b43]" : "border-transparent text-page-muted hover:border-[#c9d1da] hover:text-page-fg"
                  }`}
                >
                  {s.libelle}
                  <span className={`rounded-full px-1.5 text-xs tabular-nums ${actif ? "bg-[#e8f5ee]" : "bg-[#eef1f5]"}`}>{nombre(s.nombre)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Statistiques : bandeau du haut, 4 tuiles d'un quart de largeur */}
      <section aria-label={t("books.statsLabel")} className="grid grid-cols-2 gap-4 lg:grid-cols-4" data-stats="livres">
        <StatCard compact icon={BookOpen} tone="green" value={nombre(stats.nombreLivres)} label={t("stats.books")}
          hint={indiceLivres} />
        <StatCard compact icon={Layers} tone="green" value={nombre(stats.exemplaires)} label={t("stats.copies")}
          hint={t("stats.copiesHint", { count: stats.enRupture, n: nombre(stats.enRupture) })} />
        <StatCard compact icon={Coins} tone="slate" value={montant(stats.valeurStock)} label={t("stats.stockValue")} hint={t("stats.stockValueHint")} />
        <StatCard compact icon={ShoppingBag} tone="amber" value={nombre(stats.exemplairesVendus)} label={t("stats.sold")} hint={t("stats.soldHintSince")} />
      </section>

      {/* Filtre par type : liens (URL partageable, conservée au rafraîchissement) */}
      {/* Filtre par type et, à côté, recherche par nom */}
      <div className="flex flex-wrap items-center gap-3">
        <nav aria-label={t("books.filterLabel")} className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium text-page-muted">{t("books.filterLabel")}</span>
          <ul className="m-0 inline-flex max-w-full list-none gap-1 overflow-x-auto rounded-lg border border-card-border bg-white p-1">
            {filtres.map((f) => {
              const actif = f.valeur === type;
              return (
                <li key={f.valeur ?? "tous"}>
                  <Link
                    href={cheminLivres(f.valeur, propriete, recherche, etatStock)}
                    scroll={false}
                    aria-current={actif ? "page" : undefined}
                    data-filtre={f.valeur ?? "tous"}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 sm:gap-2 sm:px-3 text-sm font-medium no-underline transition-colors ${
                      actif ? "bg-[#22804f] text-white" : "text-page-muted hover:bg-[#f4f6f9] hover:text-page-fg"
                    }`}
                  >
                    {f.libelle}
                    <span className={`rounded-full px-1.5 text-xs tabular-nums ${actif ? "bg-white/20" : "bg-[#eef1f5]"}`}>{nombre(f.nombre)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {/* Filtre par état du stock (même seuils que les badges des cartes) ; un 2e clic retire le filtre */}
        <nav aria-label={t("books.stockFilterLabel")} className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium text-page-muted">{t("books.stockFilterShort")}</span>
          <ul className="m-0 inline-flex max-w-full list-none gap-1 overflow-x-auto rounded-lg border border-card-border bg-white p-1">
            {filtresStock.map((f) => {
              const actif = f.valeur === etatStock;
              const couleurs = f.valeur === "rupture"
                ? { actif: "bg-[#c2413a] text-white", pastille: "bg-[#fdecea] text-[#a3302a]" }
                : { actif: "bg-[#f4b740] text-[#3d2a00]", pastille: "bg-[#fff4dc] text-[#7a5200]" };
              return (
                <li key={f.valeur}>
                  <Link
                    href={cheminLivres(type, propriete, recherche, actif ? null : f.valeur)}
                    scroll={false}
                    aria-current={actif ? "page" : undefined}
                    data-filtre-stock={f.valeur}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 sm:gap-2 sm:px-3 text-sm font-medium no-underline transition-colors ${
                      actif ? couleurs.actif : "text-page-muted hover:bg-[#f4f6f9] hover:text-page-fg"
                    }`}
                  >
                    {f.libelle}
                    <span className={`rounded-full px-1.5 text-xs tabular-nums ${actif ? "bg-white/25" : couleurs.pastille}`}>{nombre(f.nombre)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <ChampRecherche
          valeurInitiale={recherche}
          chemin="/librairie/livres"
          parametres={{ ...(propriete === "achete" ? { propriete } : {}), ...(type ? { type } : {}), ...(etatStock ? { stock: etatStock } : {}) }}
          libelle={t("books.searchLabel")}
          placeholder={t("books.searchPlaceholder")}
          libelleEffacer={t("books.searchClear")}
        />
      </div>
    </LivresManager>
  );
}
