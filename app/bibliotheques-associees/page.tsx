import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { ListeAssociees } from "@/components/associees/liste-associees";
import { listerBibliothequesAssociees } from "@/lib/livres/associees";
import type { BibliothequeAssociee } from "@/lib/livres/associees-types";
import { bibliothequeCorrespond } from "@/lib/livres/autres-types";
import { normaliserRecherche, RECHERCHE_LONGUEUR_MAX } from "@/lib/livres/recherche";

type Props = { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> };

/** Seuil des filtres de commission, le même que pour les Bibliothèques partenaires. */
const SEUIL_COMMISSION = 20;

export const generateMetadata = () => sectionMetadata("associatedLibraries");

/**
 * Bibliothèques associées : mêmes statistiques et filtre par commission (?commission=)
 * que les Bibliothèques partenaires, recherche (nom ou téléphone, ?q=), une carte par
 * bibliothèque, création et modification de la fiche. L'historique des transferts
 * est dans l'espace de chaque bibliothèque.
 */
export default async function BibliothequesAssocieesPage({ searchParams }: Props) {
  const parametres = await searchParams;
  const recherche = typeof parametres.q === "string" ? parametres.q.replace(/\s+/g, " ").trim().slice(0, RECHERCHE_LONGUEUR_MAX) : "";
  const commission = parametres.commission === "haute" || parametres.commission === "basse" ? parametres.commission : null;
  let bibliotheques: BibliothequeAssociee[];
  try {
    bibliotheques = await listerBibliothequesAssociees();
  } catch (e) {
    console.error("Chargement des bibliothèques associées :", e);
    return <ErreurChargement />;
  }
  const q = normaliserRecherche(recherche);
  const trouvees = bibliotheques.filter((b) => bibliothequeCorrespond(b, q, normaliserRecherche));
  const hautes = trouvees.filter((b) => b.commission >= SEUIL_COMMISSION);
  const basses = trouvees.filter((b) => b.commission < SEUIL_COMMISSION);
  const affichees = commission === "haute" ? hautes : commission === "basse" ? basses : trouvees;
  return (
    <ListeAssociees bibliotheques={affichees} toutes={bibliotheques} recherche={recherche} commission={commission} seuil={SEUIL_COMMISSION}
      compteurs={{ tous: trouvees.length, haute: hautes.length, basse: basses.length }} />
  );
}
