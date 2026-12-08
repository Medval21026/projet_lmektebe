import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { BibliothequesListe } from "@/components/autres/bibliotheques-liste";
import { listerBibliothequesAutres } from "@/lib/livres/autres";
import { bibliothequeCorrespond, type BibliothequeAutre } from "@/lib/livres/autres-types";
import { normaliserRecherche, RECHERCHE_LONGUEUR_MAX } from "@/lib/livres/recherche";

type Props = { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

export const generateMetadata = () => sectionMetadata("otherLibraries");

/**
 * Bibliothèques des autres : une carte par bibliothèque partenaire (nom,
 * téléphone, commission, logo) ; chaque carte ouvre la page de la bibliothèque.
 */
export default async function BibliothequesAutresPage({ searchParams }: Props) {
  const brut = (await searchParams).q;
  const recherche = typeof brut === "string" ? brut.replace(/\s+/g, " ").trim().slice(0, RECHERCHE_LONGUEUR_MAX) : "";
  let bibliotheques: BibliothequeAutre[];
  try {
    bibliotheques = await listerBibliothequesAutres();
  } catch (e) {
    console.error("Chargement des bibliothèques des autres :", e);
    return <ErreurChargement />;
  }
  // Recherche par nom ou par numéro de téléphone (?q=)
  const q = normaliserRecherche(recherche);
  const trouvees = bibliotheques.filter((b) => bibliothequeCorrespond(b, q, normaliserRecherche));
  return <BibliothequesListe bibliotheques={trouvees} total={bibliotheques.length} recherche={recherche} />;
}
