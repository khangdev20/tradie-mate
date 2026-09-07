import type { Metadata } from "next";
import PublicLayout from "@/components/layout/PublicLayout";
import { TrackPage } from "@/screens/TrackPage";

export const metadata: Metadata = {
  title: "Live job tracking | TradieMate",
  description: "Follow your tradie in real time — live ETA and vehicle details.",
};

export default function TrackRoutePage() {
  return (
    <PublicLayout>
      <TrackPage />
    </PublicLayout>
  );
}
