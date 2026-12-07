import type { Metadata } from "next";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const metadata: Metadata = { title: "Entrepôt" };

export default function EntrepotPage() {
  return <PagePlaceholder description="Livres, achats, ventes et stock propres à l'entrepôt." />;
}
