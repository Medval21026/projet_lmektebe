import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { BibliothequesListe } from "@/components/autres/bibliotheques-liste";
import { listerBibliothequesAutres } from "@/lib/livres/autres";
import type { BibliothequeAutre } from "@/lib/livres/autres-types";

export const generateMetadata = () => sectionMetadata("otherLibraries");

/**
 * Bibliothèques des autres : une carte par bibliothèque partenaire (nom,
 * téléphone, commission, logo) ; chaque carte ouvre la page de la bibliothèque.
 */
export default async function BibliothequesAutresPage() {
  let bibliotheques: BibliothequeAutre[];
  try {
    bibliotheques = await listerBibliothequesAutres();
  } catch (e) {
    console.error("Chargement des bibliothèques des autres :", e);
    return <ErreurChargement />;
  }
  return <BibliothequesListe bibliotheques={bibliotheques} />;
}
