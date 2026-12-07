import { PagePlaceholder, sectionMetadata } from "@/components/layout/page-placeholder";

export const generateMetadata = () => sectionMetadata("bookstore");

export default function LibrairiePage() {
  return <PagePlaceholder section="bookstore" />;
}
