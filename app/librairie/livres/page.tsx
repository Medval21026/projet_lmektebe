import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { BoutonSeuilsStock } from "@/components/livres/seuils-stock";
import { SEUILS_DEFAUT } from "@/lib/livres/seuils-types";
import { modifierSeuilsLibrairie } from "../actions";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { LivresManager } from "@/components/livres/livres-manager";
import { cheminLivres } from "@/components/livres/chemins";
import { ChampRecherche } from "@/components/livres/champ-recherche";
import { listerLivresLibrairie } from "@/lib/livres/librairie";
import { nomCorrespond, normaliserRecherche, RECHERCHE_LONGUEUR_MAX } from "@/lib/livres/recherche";
import { ETATS_STOCK, PROPRIETES_LIVRE, TYPES_LIVRE, aEtatStock, estEtatStock, estPropriete, type EtatStock, type Livre, type ProprieteLivre, type TypeLivre } from "@/lib/livres/types";
import { lireSeuilsEspace, type ConfigurationSeuils } from "@/lib/livres/seuils";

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
 * filtres par type et par stock, recherche (les statistiques sont sur « Ma librairie »).
 */
export default async function MesLivresPage({ searchParams }: Props) {
  const parametres = await searchParams;
  const type = lireType(parametres.type);
  const propriete = lirePropriete(parametres.propriete);
  const recherche = lireRecherche(parametres.q);
  const etatStock: EtatStock | null = estEtatStock(parametres.stock) ? parametres.stock : null;

  let livres: Livre[];
  let configuration: ConfigurationSeuils;
  try {
    [livres, configuration] = await Promise.all([listerLivresLibrairie(), lireSeuilsEspace("librairie")]);
  } catch (e) {
    console.error("Chargement de « Mes livres » :", e);
    return <ErreurChargement />;
  }
  const { seuils } = configuration;

  const t = await getTranslations("librairie");
  const tn = await getTranslations("nav");
  const tp = await getTranslations("pages");
  const tTypes = await getTranslations("common.bookTypes");
  const format = await getFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });

  // Recherche par nom, puis section (propriété), puis type et état du stock ; les livres sans propriété
  // sont dans « Mes livres ». Les compteurs suivent la recherche ; ceux des types suivent le filtre de stock
  // et ceux du stock suivent le type, pour que chaque nombre corresponde au résultat d'un clic.
  const rechercheNormalisee = normaliserRecherche(recherche);
  const trouves = livres.filter((l) => nomCorrespond(l.nom, rechercheNormalisee));
  const section = trouves.filter((l) => dansSection(l, propriete));
  const parType = type ? section.filter((l) => l.type === type) : section;
  const parStock = etatStock ? section.filter((l) => aEtatStock(l, etatStock, seuils)) : section;
  const affiches = etatStock ? parType.filter((l) => aEtatStock(l, etatStock, seuils)) : parType;
  const sections = PROPRIETES_LIVRE.map((v) => ({ valeur: v, libelle: t(`ownership.${v}`), nombre: trouves.filter((l) => dansSection(l, v)).length }));
  const filtres: { valeur: TypeLivre | null; libelle: string; nombre: number }[] = [
    { valeur: null, libelle: t("books.all"), nombre: parStock.length },
    ...TYPES_LIVRE.map((v) => ({ valeur: v, libelle: tTypes(v), nombre: parStock.filter((l) => l.type === v).length })),
  ];
  const filtresStock = ETATS_STOCK.map((v) => ({ valeur: v, libelle: t(`books.stockFilter.${v}`), nombre: parType.filter((l) => aEtatStock(l, v, seuils)).length }));

  return (
    <LivresManager
      typeParDefaut={type ?? undefined}
      proprieteParDefaut={propriete}
      livres={affiches}
      tousLesLivres={livres}
      seuils={seuils}
      titre={tn("myBooks")}
      description={tp("myBooks")}
      messageVide={recherche ? t("books.noResults", { q: recherche }) : etatStock ? t(`books.emptyStock.${etatStock}`) : type ? t("books.emptyFiltered") : t("books.emptyOwnership")}
      onglets={
        <>
          {/* Sections par propriété : onglets (URL partageable ; le filtre par type est réinitialisé) */}
          <nav aria-label={t("books.ownershipLabel")} className="min-w-0">
            <ul className="-mb-px m-0 flex list-none gap-1 overflow-x-auto p-0 scrollbar-none">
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
                        actif ? "border-[#1b5e3b] text-[#17533a]" : "border-transparent text-page-muted hover:border-[#cfd8d0] hover:text-page-fg"
                      }`}
                    >
                      {s.libelle}
                      <span className={`inline-flex min-w-6 justify-center rounded-full px-1.5 py-0.5 text-xs tabular-nums ${actif ? "bg-[#e8f1eb]" : "bg-[#eef2ee]"}`}>{nombre(s.nombre)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </>
      }
    >

      {/* Une seule ligne : filtre par type, filtre par stock, recherche par nom (liens = URL partageable) */}
      <div className="card flex-row flex-wrap items-center gap-3 p-2.5 xl:flex-nowrap" data-barre-filtres>
        <nav aria-label={t("books.filterLabel")} className="min-w-0 max-w-full">
          <ul className="m-0 inline-flex max-w-full list-none gap-1 overflow-x-auto p-0 scrollbar-none">
            {filtres.map((f) => {
              const actif = f.valeur === type;
              return (
                <li key={f.valeur ?? "tous"}>
                  <Link
                    href={cheminLivres(f.valeur, propriete, recherche, etatStock)}
                    scroll={false}
                    aria-current={actif ? "page" : undefined}
                    data-filtre={f.valeur ?? "tous"}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 sm:gap-2 text-sm font-semibold no-underline transition-colors ${
                      actif ? "bg-[#1b5e3b] text-white" : "text-page-muted hover:bg-[#f2f5f2] hover:text-page-fg"
                    }`}
                  >
                    {f.libelle}
                    <span className={`inline-flex min-w-6 justify-center rounded-full px-1.5 py-0.5 text-xs tabular-nums ${actif ? "bg-white/20" : "bg-[#eef2ee]"}`}>{nombre(f.nombre)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {/* Filtre par état du stock (même seuils que les badges des cartes) ; un 2e clic retire le filtre */}
        <nav aria-label={t("books.stockFilterLabel")} className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
          <ul className="m-0 inline-flex max-w-full list-none gap-1 overflow-x-auto p-0 scrollbar-none">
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
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 sm:gap-2 text-sm font-semibold no-underline transition-colors ${
                      actif ? couleurs.actif : "text-page-muted hover:bg-[#f2f5f2] hover:text-page-fg"
                    }`}
                  >
                    {f.libelle}
                    <span className={`inline-flex min-w-6 justify-center rounded-full px-1.5 py-0.5 text-xs tabular-nums ${actif ? "bg-white/25" : couleurs.pastille}`}>{nombre(f.nombre)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {/* Seuils de rupture et de stock faible PROPRES à Ma librairie */}
        <BoutonSeuilsStock espace={(await getTranslations("stockThresholds"))("spaces.librairie")} seuils={seuils} defaut={SEUILS_DEFAUT.librairie}
          modifiable={configuration.modifiable} enregistrer={modifierSeuilsLibrairie} />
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
