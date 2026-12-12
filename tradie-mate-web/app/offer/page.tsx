// Launch Offer page — prototype UI only (no API wiring).
// Design: design/Offer.dc.html. Built from src/components/ds.
import type { Metadata } from "next";
import {
  ButtonLink,
  Card,
  CheckList,
  KeyValue,
  KeyValueList,
  Pill,
  PriceLine,
  ScheduleBars,
  Section,
  SectionHeader,
  SiteFooter,
  SiteHeader,
  StepGrid,
} from "@/components/ds";

export const metadata: Metadata = {
  title: "Launch offer · Half price for 3 months | TradieMate",
  description: "Solo is $29 a month. Pay $14.50 for your first 3 months. AUD, GST included.",
};

const NAV = [
  { label: "Home", href: "/" },
  { label: "Offer terms", href: "#fine" },
];

const MONTHS = [
  { label: "Month 1", amount: 14.5, display: "$14.50", discounted: true },
  { label: "Month 2", amount: 14.5, display: "$14.50", discounted: true },
  { label: "Month 3", amount: 14.5, display: "$14.50", discounted: true },
  { label: "Month 4", amount: 29, display: "$29" },
  { label: "Month 5", amount: 29, display: "$29" },
  { label: "Month 6", amount: 29, display: "$29" },
];

export default function OfferPage() {
  return (
    <div className="min-h-screen bg-tm-canvas text-tm-ink">
      <SiteHeader links={NAV} cta={{ label: "Claim 50% off", href: "/join" }} currentHref="/offer" />

      <main id="main">
        {/* Hero */}
        <Section tone="soft" grid labelledBy="offer-title">
          <div className="flex flex-wrap items-center justify-between gap-x-16 gap-y-14">
            <div className="min-w-0 max-w-[600px] flex-[1_1_480px]">
              <Pill tone="ink">Launch offer</Pill>
              <h1 id="offer-title" className="mt-6 text-tm-hero text-balance">
                Half price for your first 3 months.
              </h1>
              <p className="mt-5 max-w-[480px] text-tm-lead text-tm-muted">
                Solo is $29 a month. Pay $14.50 until month 4.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <ButtonLink href="/join" size="xl">
                  Claim 50% off
                </ButtonLink>
                <ButtonLink href="#compare" size="xl" variant="secondary">
                  See what you pay
                </ButtonLink>
              </div>
              <p className="mt-4 text-tm-small text-tm-muted">
                Open for the first 3 months after launch. Cancel any time.
              </p>
            </div>

            {/* Receipt-style summary card */}
            <Card tone="surface" shape="mock" className="w-[380px] max-w-full border border-tm-hairline">
              <div className="border-b border-dashed border-tm-hairline-strong pb-3.5 text-center">
                <p className="text-[12px] tracking-[1px] text-tm-muted">PLAN 02</p>
                <p className="mt-0.5 text-[26px] font-semibold tracking-[-0.6px]">Solo</p>
              </div>
              <div className="pt-3 pb-1">
                <PriceLine label="Month 1" value="$14.50" />
                <PriceLine label="Month 2" value="$14.50" />
                <PriceLine label="Month 3" value="$14.50" />
                <PriceLine label="Month 4 onwards" value="$29.00" className="text-tm-muted" />
              </div>
              <div className="mt-3 flex items-baseline justify-between border-t-2 border-tm-ink pt-3.5">
                <span className="text-[13px] font-semibold tracking-[0.6px]">YOU SAVE</span>
                <span className="text-[44px] leading-none font-semibold tracking-[-1.4px] text-tm-cta tabular-nums">$43.50</span>
              </div>
              <p className="mt-1.5 text-right text-[12px] text-tm-muted">AUD, GST included</p>
            </Card>
          </div>
        </Section>

        {/* First 6 months comparison */}
        <Section id="compare" labelledBy="compare-title">
          <SectionHeader id="compare-title" title="Your first 6 months" />
          <Card tone="outline" shape="feature" className="mt-8 flex-row flex-wrap items-stretch gap-x-12 gap-y-8">
            <div className="flex-[2_1_520px]">
              <div className="flex flex-wrap gap-5 text-tm-caption text-tm-muted">
                <span className="inline-flex items-center gap-2">
                  <span className="size-3 rounded-[4px] bg-tm-cta" aria-hidden />
                  50% off
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="size-3 rounded-[4px] bg-tm-hairline-strong" aria-hidden />
                  Full price
                </span>
              </div>
              <ScheduleBars
                label="Your first six months: $14.50 a month for months 1 to 3, then $29 a month from month 4"
                months={MONTHS}
              />
            </div>
            <div className="flex flex-[1_1_240px] flex-col justify-center border-l border-dashed border-tm-hairline-strong pl-8">
              <p className="text-tm-caption text-tm-muted">First 3 months</p>
              <s className="mt-3 text-[20px] text-tm-muted">$87.00</s>
              <p className="text-[48px] leading-tight font-semibold tracking-[-1.6px] tabular-nums">$43.50</p>
              <p className="mt-1.5 text-tm-small font-semibold text-tm-cta">You keep $43.50</p>
            </div>
          </Card>
        </Section>

        {/* How to claim */}
        <Section labelledBy="how-title" tone="soft">
          <SectionHeader id="how-title" title="How to claim it" />
          <StepGrid
            className="mt-8"
            steps={[
              { title: "Join early access", body: "Add your ABN and mobile number." },
              { title: "Pick Solo", body: "The discount applies by itself. No code." },
              { title: "Pay half, then full", body: "$14.50 for 3 months, then $29." },
            ]}
          />
        </Section>

        {/* What's included + fine print */}
        <Section id="fine" labelledBy="included-title">
          <Card tone="outline" shape="feature" className="flex-row flex-wrap items-start gap-x-14 gap-y-8 border-dashed border-tm-hairline-strong">
            <div className="flex-[1_1_280px]">
              <SectionHeader id="included-title" title="Everything in Solo" />
            </div>
            <div className="flex-[1_1_360px]">
              <CheckList
                items={[
                  "Unlimited jobs and invoices",
                  "Tap to pay on site",
                  "Live arrival time for customers",
                  "Xero sync and tax-time report",
                  "Licence and insurance reminders",
                ]}
              />
            </div>
          </Card>
          <p className="mt-4 max-w-[820px] text-tm-caption text-tm-muted">
            The 50% discount applies to the first 3 monthly payments of a new Solo subscription, for tradies who join in
            the first 3 months after launch. Then $29 a month. AUD, GST included. Card payments are charged by Stripe.
            Cancel any time. Not combined with other discounts. The free plan stays free.
          </p>
          <KeyValueList className="mt-8 max-w-[420px]">
            <KeyValue label="Solo, first 3 months" value="$14.50 / mo" />
            <KeyValue label="Solo, month 4 onwards" value="$29.00 / mo" />
            <KeyValue label="You save over 3 months" value="$43.50" strong />
          </KeyValueList>
        </Section>

        {/* Closing forest band */}
        <Section className="pt-0!">
          <Card tone="forest" shape="feature" className="tm-grid items-center px-10 py-16 text-center [--tm-grid-color:var(--tm-forest-line)]">
            <h2 className="text-tm-h2 text-white">Pay half while you get going.</h2>
            <p className="mt-3 text-tm-lead text-tm-on-forest-muted">$14.50 a month for your first 3 months.</p>
            <div className="mt-7">
              <ButtonLink href="/join" variant="onForest" size="xl">
                Claim 50% off
              </ButtonLink>
            </div>
          </Card>
        </Section>

      </main>

      <SiteFooter
        links={[
          { label: "Home", href: "/" },
          { label: "Privacy", href: "#" },
          { label: "Terms", href: "#" },
          { label: "Contact", href: "#" },
        ]}
        disclaimer="TradieMate is a software platform. Tradies are independent businesses."
        note="Made in Brisbane"
      />
    </div>
  );
}
