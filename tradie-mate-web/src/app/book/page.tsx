// Request-a-booking route — prototype UI only (no API wiring).
import type { Metadata } from "next";
import { BackLink } from "@/components/ds";
import { BookScreen } from "./BookScreen";

export const metadata: Metadata = {
  title: "Request a booking | TradieMate",
  description: "Tell the tradie what needs doing and when. They reply with a quote.",
};

export default function BookPage() {
  return (
    <main id="main" className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col bg-tm-canvas px-5 py-9 text-tm-ink sm:px-8">
      <BackLink href="/marketplace">Back to results</BackLink>
      <h1 className="mt-2 text-[28px] font-semibold tracking-[-0.7px]">Request a booking</h1>
      <div className="mt-5 flex flex-1 flex-col">
        <BookScreen />
      </div>
    </main>
  );
}
