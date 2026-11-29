// Customer onboarding guide route — prototype UI only (no API wiring).
import type { Metadata } from "next";
import { GuideScreen } from "./GuideScreen";

export const metadata: Metadata = {
  title: "Getting started | TradieMate",
  description: "A quick tour: see quotes, pay in a tap, and book again.",
};

export default function GuidePage() {
  return (
    <main id="main" className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col bg-tm-canvas px-5 py-9 text-tm-ink sm:px-8">
      <GuideScreen />
    </main>
  );
}
