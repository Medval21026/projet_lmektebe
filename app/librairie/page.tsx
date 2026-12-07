import type { Metadata } from "next";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const metadata: Metadata = { title: "Ma librairie" };

export default function LibrairiePage() {
  return <PagePlaceholder description="Livres, achats, ventes et stock propres à ma librairie." />;
}
