import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { BibliothequesListe } from "@/components/autres/bibliotheques-liste";
import { listerBibliothequesAutres } from "@/lib/livres/autres";
import { bibliothequeCorrespond, type BibliothequeAutre } from "@/lib/livres/autres-types";
import { normaliserRecherche, RECHERCHE_LONGUEUR_MAX } from "@/lib/livres/recherche";

type Props = { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

/** Seuil des filtres de commission (« 20 % et plus » / « moins de 20 % »). */
const SEUIL_COMMISSION = 20;

export const generateMetadata = () => sectionMetadata("otherLibraries");

/**
 * Bibliothèques des autres : statistiques, recherche (nom ou téléphone), filtre
 * par commission et une carte par bibliothèque partenaire.
 */
export default async function BibliothequesAutresPage({ searchParams }: Props) {
  const parametres = await searchParams;
  const recherche = typeof parametres.q === "string" ? parametres.q.replace(/\s+/g, " ").trim().slice(0, RECHERCHE_LONGUEUR_MAX) : "";
  const commission = parametres.commission === "haute" || parametres.commission === "basse" ? parametres.commission : null;
  let bibliotheques: BibliothequeAutre[];
  try {
    bibliotheques = await listerBibliothequesAutres();
  } catch (e) {
    console.error("Chargement des bibliothèques des autres :", e);
    return <ErreurChargement />;
  }
  // Recherche par nom ou par numéro de téléphone (?q=), puis filtre de commission (?commission=)
  const q = normaliserRecherche(recherche);
  const trouvees = bibliotheques.filter((b) => bibliothequeCorrespond(b, q, normaliserRecherche));
  const affichees = commission === "haute" ? trouvees.filter((b) => b.commission >= SEUIL_COMMISSION)
    : commission === "basse" ? trouvees.filter((b) => b.commission < SEUIL_COMMISSION) : trouvees;
  return (
    <BibliothequesListe bibliotheques={affichees} toutes={bibliotheques} recherche={recherche} commission={commission} seuil={SEUIL_COMMISSION}
      compteurs={{ tous: trouvees.length, haute: trouvees.filter((b) => b.commission >= SEUIL_COMMISSION).length, basse: trouvees.filter((b) => b.commission < SEUIL_COMMISSION).length }} />
  );
}
