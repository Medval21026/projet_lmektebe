import { PagePlaceholder, sectionMetadata } from "@/components/layout/page-placeholder";

export const generateMetadata = () => sectionMetadata("dashboard");

export default function DashboardPage() {
  return <PagePlaceholder section="dashboard" />;
}
