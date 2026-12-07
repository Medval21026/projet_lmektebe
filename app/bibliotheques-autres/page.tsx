import type { Metadata } from "next";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const metadata: Metadata = { title: "Bibliothèques des autres" };

export default function BibliothequesAutresPage() {
  return <PagePlaceholder description="Livres confiés par d'autres bibliothèques : dépôts, ventes, commissions et règlements." />;
}
