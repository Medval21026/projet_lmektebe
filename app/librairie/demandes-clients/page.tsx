import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { ChampRecherche } from "@/components/livres/champ-recherche";
import { DemandesManager } from "@/components/livres/demandes/demandes-manager";
import { StatCard } from "@/components/livres/stat-card";
import { CircleCheck, ClipboardList, Clock, TrendingUp } from "lucide-react";
import { listerDemandesClients } from "@/lib/livres/demandes-clients";
import { STATUTS_DEMANDE, estStatutDemande, type DemandeClient, type StatutDemande } from "@/lib/livres/demandes-types";
import { nomCorrespond, normaliserRecherche, RECHERCHE_LONGUEUR_MAX } from "@/lib/livres/recherche";

type Props = { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

const CHEMIN = "/librairie/demandes-clients";

/** Recherche (?q=), nettoyée et bornée. */
function lireRecherche(brut: string | string[] | undefined): string {
  return typeof brut === "string" ? brut.replace(/\s+/g, " ").trim().slice(0, RECHERCHE_LONGUEUR_MAX) : "";
}

/** Lien d'un filtre d'état, en gardant la recherche. */
function cheminDemandes(etat: StatutDemande | null, recherche: string): string {
  const p = new URLSearchParams();
  if (etat) p.set("etat", etat);
  if (recherche) p.set("q", recherche);
  const qs = p.toString();
  return qs ? `${CHEMIN}?${qs}` : CHEMIN;
}

/** Correspondance par nom du livre ou par chiffres du téléphone (espaces et tirets ignorés). */
function correspond(d: DemandeClient, rechercheNormalisee: string, chiffres: string): boolean {
  if (nomCorrespond(d.nomLivre, rechercheNormalisee)) return true;
  return chiffres.length > 0 && !!d.telephone && d.telephone.replace(/\D/g, "").includes(chiffres);
}

export const generateMetadata = () => sectionMetadata("clientOrders");

/** Achats pour clients : demandes, filtre par état et recherche par livre ou téléphone. */
export default async function DemandesClientsPage({ searchParams }: Props) {
  const parametres = await searchParams;
  const etat = estStatutDemande(parametres.etat) ? parametres.etat : null;
  const recherche = lireRecherche(parametres.q);

  let demandes: DemandeClient[];
  try {
    demandes = await listerDemandesClients();
  } catch (e) {
    console.error("Chargement des demandes des clients :", e);
    return <ErreurChargement />;
  }

  const t = await getTranslations("clientOrders");
  const tn = await getTranslations("nav");
  const format = await getFormatter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });

  // Statistiques sur toutes les demandes (indépendantes des filtres) ; taux d'achèvement hors demandes annulées
  const enAttente = demandes.filter((d) => d.statut === "en_attente").length;
  const terminees = demandes.filter((d) => d.statut === "termine").length;
  const actives = demandes.length - demandes.filter((d) => d.statut === "annule").length;
  const taux = actives > 0 ? Math.round((terminees / actives) * 100) : 0;

  // Recherche, puis état ; les compteurs des filtres suivent la recherche.
  const rechercheNormalisee = normaliserRecherche(recherche);
  const chiffres = recherche.replace(/\D/g, "");
  const trouvees = recherche ? demandes.filter((d) => correspond(d, rechercheNormalisee, chiffres)) : demandes;
  const affichees = etat ? trouvees.filter((d) => d.statut === etat) : trouvees;
  const filtres: { valeur: StatutDemande | null; libelle: string; nombre: number }[] = [
    { valeur: null, libelle: t("all"), nombre: trouvees.length },
    ...STATUTS_DEMANDE.map((s) => ({ valeur: s, libelle: t(`status.${s}`), nombre: trouvees.filter((d) => d.statut === s).length })),
  ];

  return (
    <DemandesManager
      demandes={affichees}
      messageVide={recherche ? t("noResults", { q: recherche }) : etat ? t("emptyFiltered") : t("empty")}
      titre={tn("clientOrders")}
      description={t("intro")}
      statistiques={
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" data-stats="demandes">
          <StatCard icon={ClipboardList} tone="green" value={nombre(demandes.length)} label={t("stats.total")} />
          <StatCard icon={Clock} tone="amber" value={nombre(enAttente)} label={t("stats.pending")} />
          <StatCard icon={CircleCheck} tone="slate" value={nombre(terminees)} label={t("stats.completed")} />
          <StatCard icon={TrendingUp} tone="blue" value={`${nombre(taux)}%`} label={t("stats.completionRate")} />
        </div>
      }
    >
      {/* Filtre par état et, à côté, recherche par livre ou téléphone */}
      <div className="card flex-row flex-wrap items-center gap-3 p-2.5" data-barre-filtres>
        <nav aria-label={t("statusFilterLabel")} className="min-w-0 max-w-full">
          <ul className="m-0 inline-flex max-w-full list-none gap-1 overflow-x-auto p-0 scrollbar-none">
            {filtres.map((f) => {
              const actif = f.valeur === etat;
              return (
                <li key={f.valeur ?? "toutes"}>
                  <Link
                    href={cheminDemandes(f.valeur, recherche)}
                    scroll={false}
                    aria-current={actif ? "page" : undefined}
                    data-filtre-etat={f.valeur ?? "toutes"}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold no-underline transition-colors ${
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
        <ChampRecherche
          valeurInitiale={recherche}
          chemin={CHEMIN}
          parametres={etat ? { etat } : {}}
          libelle={t("searchLabel")}
          placeholder={t("searchPlaceholder")}
          libelleEffacer={t("searchClear")}
        />
      </div>
    </DemandesManager>
  );
}
