import type { Metadata } from "next";
import PublicLayout from "@/components/layout/PublicLayout";
import { EnterprisePortalPage } from "@/screens/EnterprisePortalPage";

export const metadata: Metadata = {
  title: "Enterprise Portal | TradieMate",
  description:
    "Dispatch licence-verified tradies to property maintenance jobs from one portal.",
};

export default function EnterpriseRoutePage() {
  return (
    <PublicLayout>
      <EnterprisePortalPage />
    </PublicLayout>
  );
}
