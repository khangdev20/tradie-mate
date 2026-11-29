// Customer pay-invoice route — prototype UI only (no API wiring).
import type { Metadata } from "next";
import { PayScreen } from "./PayScreen";

export const metadata: Metadata = {
  title: "Pay invoice | TradieMate",
  description: "Pay your invoice by card, Apple Pay or PayID. Money goes straight to your tradie.",
};

export default function PayPage() {
  return (
    <main id="main" className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col bg-tm-canvas text-tm-ink">
      <PayScreen />
    </main>
  );
}
