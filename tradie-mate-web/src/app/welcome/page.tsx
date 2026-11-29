// Customer welcome page — prototype UI only (no API wiring).
// Design: design/Welcome.dc.html. Built from src/components/ds.
import type { Metadata } from "next";
import { Avatar, ButtonLink, NumberedList, Notice } from "@/components/ds";

export const metadata: Metadata = {
  title: "Welcome | TradieMate",
  description: "See quotes, pay invoices and book your next visit. No account needed to start.",
};

export default function WelcomePage() {
  return (
    <main id="main" className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col bg-tm-canvas px-5 py-9 text-tm-ink sm:px-8">
      <div className="flex items-center gap-3">
        <Avatar name="Jake Morgan" size={48} />
        <div>
          <p className="text-tm-body font-medium">Jake Morgan</p>
          <p className="text-[14px] text-tm-muted">Plumber · Licensed · ABN checked</p>
        </div>
      </div>

      <h1 className="mt-8 text-[36px] leading-[1.15] font-semibold tracking-[-1px] text-balance">
        Hi Sarah, your jobs with Jake in one place.
      </h1>
      <p className="mt-2.5 text-tm-small text-tm-muted">
        See quotes, pay invoices and book your next visit. No account needed to start.
      </p>

      <NumberedList
        className="mt-5 border-t border-tm-hairline"
        items={[
          { title: "See your quote or invoice", body: "Everything Jake has sent you, with GST shown." },
          { title: "Pay in a tap", body: "Card, Apple Pay or PayID. Money goes straight to Jake." },
          { title: "Book again", body: "Pick a time and follow Jake's arrival live." },
        ]}
      />

      <div className="mt-auto flex flex-col gap-2.5 pt-10">
        <Notice>Jake is an independent tradie. TradieMate provides the booking and payment tools.</Notice>
        <ButtonLink href="/guide" size="lg" fullWidth className="mt-1.5">
          Continue on the website
        </ButtonLink>
        <ButtonLink href="#" size="lg" variant="secondary" fullWidth>
          Get the app instead
        </ButtonLink>
      </div>
    </main>
  );
}
