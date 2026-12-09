import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { ListeAssociees } from "@/components/associees/liste-associees";
import { listerBibliothequesAssociees } from "@/lib/livres/associees";
import type { BibliothequeAssociee } from "@/lib/livres/associees-types";

export const generateMetadata = () => sectionMetadata("associatedList");

/** Bibliothèques associées : une carte par bibliothèque, création et modification de la fiche. */
export default async function BibliothequesAssocieesPage() {
  let bibliotheques: BibliothequeAssociee[];
  try {
    bibliotheques = await listerBibliothequesAssociees();
  } catch (e) {
    console.error("Chargement des bibliothèques associées :", e);
    return <ErreurChargement />;
  }
  return <ListeAssociees bibliotheques={bibliotheques} />;
}
