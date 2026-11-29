// Tradie sign-up route — prototype UI only (no API wiring).
// Design: design/Join.dc.html. Built from src/components/ds.
import type { Metadata } from "next";
import { CheckList, Wordmark } from "@/components/ds";
import { JoinWizard } from "./JoinWizard";

export const metadata: Metadata = {
  title: "Get set up in about 10 minutes | TradieMate",
  description: "Quotes, invoices and payments, built for tradies. Free to start. No lock-in.",
};

export default function JoinPage() {
  return (
    <main id="main" className="flex min-h-screen flex-col bg-tm-canvas text-tm-ink lg:flex-row">
      {/* Left promo panel */}
      <aside className="flex flex-col bg-tm-fill px-8 py-12 sm:px-16 lg:w-[480px] lg:shrink-0 lg:py-16 xl:w-[560px]">
        <Wordmark />
        <div className="flex flex-1 flex-col justify-center py-10">
          <h1 className="text-[clamp(32px,4vw,44px)] leading-[1.14] font-semibold tracking-[-1px]">
            Get set up in about 10 minutes
          </h1>
          <p className="mt-4 text-[17px] leading-7 text-tm-muted">
            Quotes, invoices and payments, built for tradies.
          </p>
          <CheckList
            className="mt-9 gap-[18px]"
            items={[
              "Get paid straight to your bank",
              "Quotes, invoices and GST done for you",
              "Bring your existing customers in with one text",
            ]}
          />
        </div>
        <p className="text-[13px] text-tm-muted">Free to start. No lock-in.</p>
      </aside>

      {/* Right wizard */}
      <section className="flex flex-1 items-center justify-center px-5 py-12 sm:px-8 lg:py-16">
        <div className="w-full max-w-[440px]">
          <JoinWizard />
        </div>
      </section>
    </main>
  );
}
