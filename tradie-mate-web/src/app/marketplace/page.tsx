import type { Metadata } from "next";
import PublicLayout from "@/components/layout/PublicLayout";
import { MarketplacePage } from "@/screens/MarketplacePage";

export const metadata: Metadata = {
  title: "Marketplace | TradieMate",
  description:
    "Book verified local tradies for your job — escrow-protected payments included.",
};

export default function MarketplaceRoutePage() {
  return (
    <PublicLayout>
      <MarketplacePage />
    </PublicLayout>
  );
}
