import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { BoutonSeuilsStock } from "@/components/livres/seuils-stock";
import { SEUILS_DEFAUT } from "@/lib/livres/seuils-types";
import { modifierSeuilsEntrepot } from "../actions";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { ChampRecherche } from "@/components/livres/champ-recherche";
import { LivresEntrepot } from "@/components/entrepot/livres-entrepot";
import { listerLivresEntrepot } from "@/lib/livres/entrepot";
import { nomCorrespond, normaliserRecherche, RECHERCHE_LONGUEUR_MAX } from "@/lib/livres/recherche";
import { ETATS_STOCK, TYPES_LIVRE, aEtatStock, estEtatStock, type EtatStock, type Livre, type TypeLivre } from "@/lib/livres/types";
import { lireSeuilsEspace, type ConfigurationSeuils } from "@/lib/livres/seuils";

type Props = { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

export const generateMetadata = () => sectionMetadata("warehouseBooks");

/** URL de la page Livres de l'entrepôt : type, état du stock et recherche, tous facultatifs. */
function cheminLivresEntrepot(type?: TypeLivre | null, recherche?: string | null, stock?: EtatStock | null): string {
  const params = new URLSearchParams();
  if (type) params.set("type", type);
  if (stock) params.set("stock", stock);
  const q = recherche?.trim();
  if (q) params.set("q", q);
  const requete = params.toString();
  return requete ? `/entrepot/livres?${requete}` : "/entrepot/livres";
}

/**
 * Livres de l'Entrepôt : filtres par type et par stock (seuils PROPRES à l'Entrepôt, modifiables
 * ici ; initialement rupture : 30 ou moins, stock faible : 31 à 70), recherche par nom, cartes avec Quantité / Modifier / Supprimer (vente par groupe dans l'en-tête).
 */
export default async function LivresEntrepotPage({ searchParams }: Props) {
  const parametres = await searchParams;
  const type = typeof parametres.type === "string" && (TYPES_LIVRE as readonly string[]).includes(parametres.type) ? (parametres.type as TypeLivre) : null;
  const recherche = typeof parametres.q === "string" ? parametres.q.replace(/\s+/g, " ").trim().slice(0, RECHERCHE_LONGUEUR_MAX) : "";
  const etatStock: EtatStock | null = estEtatStock(parametres.stock) ? parametres.stock : null;

  let livres: Livre[];
  let configuration: ConfigurationSeuils;
  try {
    [livres, configuration] = await Promise.all([listerLivresEntrepot(), lireSeuilsEspace("entrepot")]);
  } catch (e) {
    console.error("Chargement des livres de l'entrepôt :", e);
    return <ErreurChargement />;
  }
  const { seuils } = configuration;

  const t = await getTranslations("librairie");
  const te = await getTranslations("entrepot");
  const tn = await getTranslations("nav");
  const tp = await getTranslations("pages");
  const tTypes = await getTranslations("common.bookTypes");
  const format = await getFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });

  // Recherche, puis type et état du stock ; les compteurs des types suivent le filtre de stock
  // et ceux du stock suivent le type, pour que chaque nombre corresponde au résultat d'un clic.
  const trouves = livres.filter((l) => nomCorrespond(l.nom, normaliserRecherche(recherche)));
  const parType = type ? trouves.filter((l) => l.type === type) : trouves;
  const parStock = etatStock ? trouves.filter((l) => aEtatStock(l, etatStock, seuils)) : trouves;
  const affiches = etatStock ? parType.filter((l) => aEtatStock(l, etatStock, seuils)) : parType;
  const filtres: { valeur: TypeLivre | null; libelle: string; nombre: number }[] = [
    { valeur: null, libelle: t("books.all"), nombre: parStock.length },
    ...TYPES_LIVRE.map((v) => ({ valeur: v, libelle: tTypes(v), nombre: parStock.filter((l) => l.type === v).length })),
  ];
  const filtresStock = ETATS_STOCK.map((v) => ({ valeur: v, libelle: t(`books.stockFilter.${v}`), nombre: parType.filter((l) => aEtatStock(l, v, seuils)).length }));
  const messageVide = livres.length === 0 ? te("books.empty")
    : recherche ? t("books.noResults", { q: recherche }) : etatStock ? t(`books.emptyStock.${etatStock}`) : t("books.emptyFiltered");

  return (
    <LivresEntrepot titre={tn("warehouseBooks")} description={tp("warehouseBooks")} livres={affiches} tousLesLivres={livres} seuils={seuils}
      typeParDefaut={type ?? undefined} messageVide={messageVide}>
      {/* Une seule ligne : filtre par type, filtre par stock, recherche par nom (liens = URL partageable) */}
      <div className="card flex-row flex-wrap items-center gap-3 p-2.5 xl:flex-nowrap" data-barre-filtres>
        <nav aria-label={t("books.filterLabel")} className="min-w-0 max-w-full">
          <ul className="m-0 inline-flex max-w-full list-none gap-1 overflow-x-auto p-0 scrollbar-none">
            {filtres.map((f) => {
              const actif = f.valeur === type;
              return (
                <li key={f.valeur ?? "tous"}>
                  <Link href={cheminLivresEntrepot(f.valeur, recherche, etatStock)} scroll={false} aria-current={actif ? "page" : undefined} data-filtre={f.valeur ?? "tous"}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 sm:gap-2 text-sm font-semibold no-underline transition-colors ${
                      actif ? "bg-[#1b5e3b] text-white" : "text-page-muted hover:bg-[#f2f5f2] hover:text-page-fg"
                    }`}>
                    {f.libelle}
                    <span className={`inline-flex min-w-6 justify-center rounded-full px-1.5 py-0.5 text-xs tabular-nums ${actif ? "bg-white/20" : "bg-[#eef2ee]"}`}>{nombre(f.nombre)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {/* Filtre par état du stock (mêmes seuils que les badges des cartes) ; un 2e clic retire le filtre */}
        <nav aria-label={t("books.stockFilterLabel")} className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
          <ul className="m-0 inline-flex max-w-full list-none gap-1 overflow-x-auto p-0 scrollbar-none">
            {filtresStock.map((f) => {
              const actif = f.valeur === etatStock;
              const couleurs = f.valeur === "rupture"
                ? { actif: "bg-[#c2413a] text-white", pastille: "bg-[#fdecea] text-[#a3302a]" }
                : { actif: "bg-[#f4b740] text-[#3d2a00]", pastille: "bg-[#fff4dc] text-[#7a5200]" };
              return (
                <li key={f.valeur}>
                  <Link href={cheminLivresEntrepot(type, recherche, actif ? null : f.valeur)} scroll={false} aria-current={actif ? "page" : undefined} data-filtre-stock={f.valeur}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 sm:gap-2 text-sm font-semibold no-underline transition-colors ${
                      actif ? couleurs.actif : "text-page-muted hover:bg-[#f2f5f2] hover:text-page-fg"
                    }`}>
                    {f.libelle}
                    <span className={`inline-flex min-w-6 justify-center rounded-full px-1.5 py-0.5 text-xs tabular-nums ${actif ? "bg-white/25" : couleurs.pastille}`}>{nombre(f.nombre)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {/* Seuils de rupture et de stock faible PROPRES à l'Entrepôt */}
        <BoutonSeuilsStock espace={(await getTranslations("stockThresholds"))("spaces.entrepot")} seuils={seuils} defaut={SEUILS_DEFAUT.entrepot}
          modifiable={configuration.modifiable} enregistrer={modifierSeuilsEntrepot} />
        <ChampRecherche
          valeurInitiale={recherche}
          chemin="/entrepot/livres"
          parametres={{ ...(type ? { type } : {}), ...(etatStock ? { stock: etatStock } : {}) }}
          libelle={t("books.searchLabel")}
          placeholder={t("books.searchPlaceholder")}
          libelleEffacer={t("books.searchClear")}
        />
      </div>
    </LivresEntrepot>
  );
}
