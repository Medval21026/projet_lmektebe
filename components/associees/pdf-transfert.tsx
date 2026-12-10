"use client";

import { useTranslations } from "next-intl";
import { dateHeureTransfert, nomFichierTransfert, syntheseTransfert, totalLigneTransfert, type TransfertAssocie } from "@/lib/livres/associees-types";
import { genererRapportVenteEntrepot } from "@/components/entrepot/rapport-vente";
import { ActionsPdf, useMiseEnFormePdf } from "./actions-pdf";

type Props = {
  transfert: TransfertAssocie;
  bibliotheque: { nom: string; telephone: string | null };
};

/**
 * PDF d'UN transfert : chaque livre avec sa quantité, son prix unitaire et le
 * total de cette quantité ; nombre de livres, d'exemplaires et total de tous les
 * livres. Calculé dans le navigateur à partir des lignes ENREGISTRÉES du transfert
 * (rien n'est stocké). Même mise en page A4 que le rapport de vente par groupe de
 * l'Entrepôt. Comme dans Rapports > Bibliothèques : ouvrir, télécharger, imprimer.
 * Le fichier porte seulement la date de création du transfert.
 */
export function ActionsPdfTransfert({ transfert, bibliotheque }: Props) {
  const th = useTranslations("associees.history");
  const pdf = useMiseEnFormePdf("associees.pdf");
  const dateTransfert = dateHeureTransfert(transfert.date);

  const produire = () => genererRapportVenteEntrepot({
    vente: {
      id: transfert.id,
      reference: dateTransfert,
      date: transfert.date,
      nomClient: bibliotheque.nom,
      telephone: bibliotheque.telephone,
      lignes: transfert.lignes.map((l) => ({ livreId: l.livreEntrepotId, nom: l.livre, type: l.type, quantite: l.quantite, prixUnitaire: l.prixVente, total: totalLigneTransfert(l) })),
      total: syntheseTransfert(transfert.lignes).total,
    },
    rtl: pdf.rtl,
    montant: pdf.montant,
    nombre: pdf.nombre,
    dateVente: dateTransfert,
    dateGeneration: pdf.maintenant(),
    libelles: pdf.libelles,
  });

  return (
    <ActionsPdf produire={produire} nomFichier={nomFichierTransfert(transfert.date)} type="transfert" id={transfert.id}
      libelleOuvrir={th("openLabel", { date: dateTransfert })} libelleTelecharger={th("downloadLabel", { date: dateTransfert })} />
  );
}
