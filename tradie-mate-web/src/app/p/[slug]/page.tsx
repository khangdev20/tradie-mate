import type { Metadata } from "next";
import PublicLayout from "@/components/layout/PublicLayout";
import { PublicProfilePage } from "@/screens/PublicProfilePage";

export const metadata: Metadata = {
  title: "Find a verified tradie | TradieMate",
  description:
    "Licence-verified Australian tradies with real customer reviews.",
};

export default function PublicProfileRoutePage() {
  return (
    <PublicLayout>
      <PublicProfilePage />
    </PublicLayout>
  );
}
