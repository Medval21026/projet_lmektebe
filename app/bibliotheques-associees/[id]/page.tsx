import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { BRAND_NAME } from "@/i18n/brand";
import { DefinirFilAriane } from "@/components/layout/fil-ariane";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { ChampRecherche } from "@/components/livres/champ-recherche";
import { EspaceAssociee } from "@/components/associees/espace-associee";
import { lireBibliothequeAssociee, listerLivresAssocies, listerReglementsAssocies, livresTransferables } from "@/lib/livres/associees";
import { joursDepuis } from "@/lib/livres/reglements-types";
import { etatStockAssocie } from "@/lib/livres/associees-types";
import { nomCorrespond, normaliserRecherche, RECHERCHE_LONGUEUR_MAX } from "@/lib/livres/recherche";
import { ETATS_STOCK, TYPES_LIVRE, estEtatStock, type EtatStock, type TypeLivre } from "@/lib/livres/types";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

/** URL de l'espace d'une bibliothèque avec ses filtres (type, état du stock, recherche), tous facultatifs. */
function chemin(id: number, type?: TypeLivre | null, recherche?: string, stock?: EtatStock | null): string {
  const p = new URLSearchParams();
  if (type) p.set("type", type);
  if (stock) p.set("stock", stock);
  if (recherche) p.set("q", recherche);
  const r = p.toString();
  return r ? `/bibliotheques-associees/${id}?${r}` : `/bibliotheques-associees/${id}`;
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const b = /^\d{1,15}$/.test(id) ? await lireBibliothequeAssociee(Number(id)).catch(() => null) : null;
  const t = await getTranslations("nav");
  return { title: { absolute: `${b?.nom ?? t("associatedLibraries")} · ${BRAND_NAME}` } };
}

/**
 * Espace d'UNE bibliothèque associée : fiche, catalogue (ses livres uniquement,
 * filtrés par son identifiant), recherche par titre, filtres type et état du
 * stock ; « Ajouter un livre » propose les livres de l'Entrepôt ; règlement des
 * livres vendus (indicateur de jours, Historique, Faire le règlement).
 */
export default async function EspaceAssocieePage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!/^\d{1,15}$/.test(id)) notFound();
  const parametres = await searchParams;
  const type = typeof parametres.type === "string" && (TYPES_LIVRE as readonly string[]).includes(parametres.type) ? (parametres.type as TypeLivre) : null;
  const etatStock: EtatStock | null = estEtatStock(parametres.stock) ? parametres.stock : null;
  const recherche = typeof parametres.q === "string" ? parametres.q.replace(/\s+/g, " ").trim().slice(0, RECHERCHE_LONGUEUR_MAX) : "";

  let donnees;
  try {
    const bibliotheque = await lireBibliothequeAssociee(Number(id));
    if (bibliotheque) {
      const [livres, entrepot, { reglements }] = await Promise.all([
        listerLivresAssocies(bibliotheque.id), livresTransferables(bibliotheque.id), listerReglementsAssocies(bibliotheque.id),
      ]);
      donnees = { bibliotheque, livres, entrepot, reglements };
    }
  } catch (e) {
    console.error("Chargement d'une bibliothèque associée :", e);
    return <ErreurChargement />;
  }
  if (!donnees) notFound();
  const { bibliotheque, livres, entrepot, reglements } = donnees;

  const t = await getTranslations("associees");
  const tl = await getTranslations("librairie");
  const tTypes = await getTranslations("common.bookTypes");
  const format = await getFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const aEtat = (stock: number, e: EtatStock) => etatStockAssocie(stock) === e;

  // Recherche, puis type et état du stock (chaque compteur = résultat du clic correspondant)
  const trouves = livres.filter((l) => nomCorrespond(l.nom, normaliserRecherche(recherche)));
  const parType = type ? trouves.filter((l) => l.type === type) : trouves;
  const parStock = etatStock ? trouves.filter((l) => aEtat(l.stock, etatStock)) : trouves;
  const affiches = etatStock ? parType.filter((l) => aEtat(l.stock, etatStock)) : parType;
  const filtres: { valeur: TypeLivre | null; libelle: string; nombre: number }[] = [
    { valeur: null, libelle: tl("books.all"), nombre: parStock.length },
    ...TYPES_LIVRE.map((v) => ({ valeur: v, libelle: tTypes(v), nombre: parStock.filter((l) => l.type === v).length })),
  ];
  const filtresStock = ETATS_STOCK.map((v) => ({ valeur: v, libelle: tl(`books.stockFilter.${v}`), nombre: parType.filter((l) => aEtat(l.stock, v)).length }));
  const messageVide = livres.length === 0 ? t("noBooks")
    : recherche ? tl("books.noResults", { q: recherche }) : etatStock ? tl(`books.emptyStock.${etatStock}`) : tl("books.emptyFiltered");

  return (
    <>
      <DefinirFilAriane libelle={bibliotheque.nom} />
      <EspaceAssociee bibliotheque={bibliotheque} livres={affiches} total={livres.length} entrepot={entrepot} messageVide={messageVide}
        tousLesLivres={livres} reglements={reglements} joursReglement={reglements[0] ? joursDepuis(reglements[0].date) : null}>
        {livres.length > 0 && (
          <div className="card flex-row flex-wrap items-center gap-3 p-2.5 xl:flex-nowrap" data-barre-filtres>
            <nav aria-label={tl("books.filterLabel")} className="min-w-0 max-w-full">
              <ul className="m-0 inline-flex max-w-full list-none gap-1 overflow-x-auto p-0 scrollbar-none">
                {filtres.map((f) => {
                  const actif = f.valeur === type;
                  return (
                    <li key={f.valeur ?? "tous"}>
                      <Link href={chemin(bibliotheque.id, f.valeur, recherche, etatStock)} scroll={false} aria-current={actif ? "page" : undefined} data-filtre={f.valeur ?? "tous"}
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
                      <Link href={chemin(bibliotheque.id, type, recherche, actif ? null : f.valeur)} scroll={false} aria-current={actif ? "page" : undefined} data-filtre-stock={f.valeur}
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold no-underline transition-colors sm:gap-2 ${actif ? couleurs.actif : "text-page-muted hover:bg-[#f2f5f2] hover:text-page-fg"}`}>
                        {f.libelle}
                        <span className={`inline-flex min-w-6 justify-center rounded-full px-1.5 py-0.5 text-xs tabular-nums ${actif ? "bg-white/25" : couleurs.pastille}`}>{nombre(f.nombre)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <ChampRecherche valeurInitiale={recherche} chemin={`/bibliotheques-associees/${bibliotheque.id}`}
              parametres={{ ...(type ? { type } : {}), ...(etatStock ? { stock: etatStock } : {}) }}
              libelle={tl("books.searchLabel")} placeholder={tl("books.searchPlaceholder")} libelleEffacer={tl("books.searchClear")} />
          </div>
        )}
      </EspaceAssociee>
    </>
  );
}
