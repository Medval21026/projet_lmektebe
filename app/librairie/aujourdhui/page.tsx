import { getFormatter } from "next-intl/server";
import { sectionMetadata } from "@/components/layout/page-placeholder";
import { ErreurChargement } from "@/components/livres/erreur-chargement";
import { TableauJourVue } from "@/components/livres/activite-jour/tableau-jour";
import { chargerTableauJour } from "@/lib/livres/activite-jour";
import { FUSEAU_LIBRAIRIE, type TableauJour } from "@/lib/livres/activite-jour-types";

export const generateMetadata = () => sectionMetadata("today");

/** « Aujourd'hui » : activité du jour de Ma librairie en graphiques (journée de Nouakchott). */
export default async function AujourdhuiPage() {
  const maintenant = new Date();
  let tableau: TableauJour;
  try {
    tableau = await chargerTableauJour(maintenant);
  } catch (e) {
    console.error("Chargement de l'activité du jour :", e);
    return <ErreurChargement />;
  }
  const format = await getFormatter();
  return (
    <TableauJourVue
      tableau={tableau}
      dateTexte={format.dateTime(maintenant, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: FUSEAU_LIBRAIRIE, numberingSystem: "latn" })}
      heureMaj={format.dateTime(maintenant, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: FUSEAU_LIBRAIRIE, numberingSystem: "latn" })}
    />
  );
}
