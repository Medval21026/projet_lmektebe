import type { Metadata } from "next";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const metadata: Metadata = { title: "Mouvements" };

export default function MouvementsPage() {
  return <PagePlaceholder description="Historique des entrées, sorties et ajustements de stock des trois espaces." />;
}
