import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { ListeAssociees } from "@/components/associees/liste-associees";
import { listerBibliothequesAssociees } from "@/lib/livres/associees";
import type { BibliothequeAssociee } from "@/lib/livres/associees-types";
import { bibliothequeCorrespond } from "@/lib/livres/autres-types";
import { normaliserRecherche, RECHERCHE_LONGUEUR_MAX } from "@/lib/livres/recherche";

type Props = { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

export const generateMetadata = () => sectionMetadata("associatedLibraries");

/**
 * Bibliothèques associées : recherche (nom ou téléphone, ?q=), une carte par
 * bibliothèque, création et modification de la fiche. L'historique des transferts
 * est dans l'espace de chaque bibliothèque.
 */
export default async function BibliothequesAssocieesPage({ searchParams }: Props) {
  const parametres = await searchParams;
  const recherche = typeof parametres.q === "string" ? parametres.q.replace(/\s+/g, " ").trim().slice(0, RECHERCHE_LONGUEUR_MAX) : "";
  let bibliotheques: BibliothequeAssociee[];
  try {
    bibliotheques = await listerBibliothequesAssociees();
  } catch (e) {
    console.error("Chargement des bibliothèques associées :", e);
    return <ErreurChargement />;
  }
  const q = normaliserRecherche(recherche);
  const trouvees = bibliotheques.filter((b) => bibliothequeCorrespond(b, q, normaliserRecherche));
  return <ListeAssociees bibliotheques={trouvees} total={bibliotheques.length} recherche={recherche} />;
}
