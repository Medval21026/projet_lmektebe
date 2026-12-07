import type { Metadata } from "next";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const metadata: Metadata = { title: { absolute: "Tableau de bord · DAR AL-TAYSIR" } };

export default function DashboardPage() {
  return <PagePlaceholder description="Vue d'ensemble de l'activité des trois espaces : entrepôt, librairie et bibliothèques des autres." />;
}
