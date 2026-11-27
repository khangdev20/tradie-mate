// Dev-only catalogue of src/components/ds (Claude Design website components).
// Returns 404 in production and is never indexed.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  AmountSummary,
  Avatar,
  BackLink,
  Button,
  ButtonLink,
  Card,
  ChatBubble,
  CheckList,
  Checkbox,
  Display,
  EmptyState,
  Eyebrow,
  FactStrip,
  Faq,
  FaqItem,
  FeatureCard,
  Figure,
  Icon,
  ICON_NAMES,
  IconButton,
  KeyValue,
  KeyValueList,
  LineItem,
  LineItems,
  ListGroup,
  ListRow,
  LogoRow,
  LogoTile,
  MediaTile,
  MockSurface,
  Notice,
  NumberedList,
  PhoneFrame,
  PhoneInput,
  Pill,
  PriceLine,
  PricingCard,
  Rating,
  ScheduleBars,
  Section,
  SectionHeader,
  SiteFooter,
  SiteHeader,
  StatStrip,
  StatusText,
  StepGrid,
  Textarea,
  TextInput,
  VerifiedLine,
} from "@/components/ds";
import { InteractiveDemos } from "./Interactive";

export const metadata: Metadata = {
  title: "Design catalog · TradieMate",
  robots: { index: false, follow: false },
};

const NAV = [
  { label: "Find a tradie", href: "/marketplace" },
  { label: "How it works", href: "#how" },
  { label: "Pricing", href: "#pricing" },
  { label: "FAQ", href: "#faq" },
];

export default function DesignCatalogPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <div className="tm-grid min-h-screen bg-tm-canvas text-tm-ink">
      <SiteHeader links={NAV} cta={{ label: "Get early access", href: "#cta" }} currentHref="/marketplace" />

      <main id="main">
        <Section tone="soft" grid spacing="lg" labelledBy="hero-title">
          <Eyebrow>For independent tradies in Australia</Eyebrow>
          <Display id="hero-title" className="mt-5 max-w-[760px]">
            Knock off at 4. The paperwork&apos;s already done.
          </Display>
          <p className="mt-6 max-w-[620px] text-tm-lead text-tm-muted">
            Send the invoice from the driveway, take the card payment on the spot, and every job lands in Xero.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="#cta" size="xl">
              Get early access
            </ButtonLink>
            <ButtonLink href="#taxtime" size="xl" variant="secondary">
              See the tax-time report
            </ButtonLink>
          </div>
          <FactStrip className="mt-12" items={[{ label: "Free for 30 jobs a month" }, { label: "No card to start" }, { label: "Built in Brisbane" }]} />
        </Section>

        <Section labelledBy="tokens-title">
          <SectionHeader id="tokens-title" title="Buttons, icons and type" lead="Every component on this page comes from src/components/ds." />
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button size="xl">Primary xl</Button>
            <Button size="xl" variant="secondary">
              Secondary xl
            </Button>
            <Button size="lg" variant="outline" icon="message">
              Outline lg
            </Button>
            <Button size="sm">Small</Button>
            <Button size="sm" loading>
              Saving
            </Button>
            <Button size="sm" disabled>
              Disabled
            </Button>
            <Button variant="text">Text button</Button>
            <IconButton icon="search" aria-label="Search" />
            <IconButton icon="phone" appearance="soft" aria-label="Call Dave" />
          </div>
          <ul aria-label="Icons" className="mt-10 grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-4">
            {ICON_NAMES.map((n) => (
              <li key={n} className="flex flex-col items-center gap-1.5 text-tm-muted">
                <Icon name={n} />
                <span className="text-[12px]">{n}</span>
              </li>
            ))}
          </ul>
          <div className="mt-10 flex flex-col gap-2">
            <p className="text-tm-hero">Hero 64</p>
            <p className="text-tm-h2">Heading 40</p>
            <p className="text-tm-h3">Heading 20</p>
            <p className="text-tm-lead text-tm-muted">Lead 19 muted</p>
            <p className="text-tm-body">Body 16</p>
            <p className="text-tm-small">Small 15</p>
            <p className="text-tm-caption text-tm-subtle">Caption 13 subtle</p>
          </div>
        </Section>

        <Section id="what" labelledBy="what-title">
          <SectionHeader id="what-title" title="TradieMate runs the paperwork side of your trade" />
          <div className="mt-10 grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-6">
            <FeatureCard
              title="Jobs and schedule"
              body="Every job with its time and address, in order. Tap to navigate."
              replaces="the diary and a dozen texts"
              media={
                <MockSurface label="Example job list">
                  <p className="text-[14px] font-medium">8:00 AM · Blocked drain</p>
                  <p className="text-[13px] text-tm-muted">Paddington</p>
                </MockSurface>
              }
            />
            <FeatureCard title="Invoices with GST" body="Build the invoice on site. GST is worked out for you." replaces="Word templates at night" icon="receipt" />
            <FeatureCard title="Get paid on the spot" body="Customers pay by card, Apple Pay or PayID." replaces="chasing payments for weeks" icon="contactless" />
          </div>
        </Section>

        <Section tone="forest" grid labelledBy="arrival-title">
          <div className="flex flex-wrap items-center gap-12">
            <div className="min-w-[280px] flex-1">
              <SectionHeader id="arrival-title" onDark title="Customers watch you arrive" lead="Slide once to start the trip. They get a text with a live map and your arrival time." />
              <CheckList onDark className="mt-6" items={["Live map by text", "No app for the customer", "Ends when you arrive"]} />
              <div className="mt-8 flex flex-wrap gap-3">
                <ButtonLink href="#" variant="onForest" size="xl">
                  Get early access
                </ButtonLink>
                <ButtonLink href="#" variant="outlineOnForest" size="xl">
                  How tracking works
                </ButtonLink>
              </div>
            </div>
            <PhoneFrame label="Customer view: Dave is arriving in 8 minutes">
              <Figure label="Arriving in" value="8" suffix="min" />
              <div className="mt-4 flex items-center gap-3">
                <Avatar name="Dave Nguyen" size={40} />
                <div>
                  <p className="text-[14px] font-medium">Dave Nguyen</p>
                  <p className="text-[12px] text-tm-muted">Licensed plumber</p>
                </div>
              </div>
            </PhoneFrame>
          </div>
        </Section>

        <Section id="how" labelledBy="how-title" tone="soft">
          <SectionHeader id="how-title" title="How it works" lead="Dave's first job: from sign-up to money in the bank, in one morning." />
          <StepGrid
            className="mt-10"
            steps={[
              { meta: "Before your first job · 5 min", title: "Set up in minutes", body: "Add your ABN, licence and insurance." },
              { meta: "Job 1 · 8:00 AM", title: "Invoice on site", body: "GST added. The customer taps to pay." },
              { meta: "9:04 AM · same morning", title: "Money lands in your bank", body: "Paid to your bank through Stripe." },
            ]}
          />
        </Section>

        <Section labelledBy="profile-title">
          <SectionHeader id="profile-title" title="Profile and trust" />
          <BackLink href="#">Back to results</BackLink>
          <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_360px]">
            <div>
              <div className="flex items-center gap-4">
                <Avatar name="Dave Nguyen" size={96} />
                <div>
                  <h3 className="text-[28px] font-semibold tracking-[-0.6px]">Dave Nguyen</h3>
                  <p className="text-tm-small text-tm-muted">Plumber · Paddington QLD</p>
                  <div className="mt-2 flex flex-wrap items-center gap-4">
                    <Rating value={4.8} count={47} />
                    <VerifiedLine>Documents checked 12 Nov</VerifiedLine>
                  </div>
                </div>
              </div>
              <StatStrip
                className="mt-6"
                items={[
                  { label: "Jobs", value: "47" },
                  { label: "Reply", value: "12 min" },
                  { label: "Since", value: "2026" },
                ]}
              />
              <ListGroup label="Documents" className="mt-6">
                <ListRow title="Trade licence" trailing={<StatusText>Checked 12 Nov</StatusText>} />
                <ListRow title="Public liability insurance" trailing={<StatusText>Checked 12 Nov</StatusText>} />
                <ListRow title="White Card" trailing={<StatusText tone="warning">Expires in 14 days</StatusText>} />
                <ListRow title="Police check" trailing={<StatusText tone="danger">Expired</StatusText>} />
                <ListRow title="Service area" subtitle="Within 25 km of Paddington" href="#" />
              </ListGroup>
              <div className="mt-6 grid grid-cols-3 gap-4">
                <MediaTile caption="Hot water unit" />
                <MediaTile caption="Blocked drain" />
                <MediaTile caption="Kitchen tap" />
              </div>
            </div>
            <Card tone="fill" shape="panel" className="gap-4 self-start lg:sticky lg:top-6">
              <Figure value="$95" suffix="/hr" label="From" />
              <StatusText emphasis="quiet">Available this week</StatusText>
              <ButtonLink href="#" fullWidth>
                Request booking
              </ButtonLink>
              <ButtonLink href="#" variant="outline" fullWidth>
                Message
              </ButtonLink>
              <p className="text-[13px] text-tm-muted">You agree the work and price with Dave and pay Dave directly.</p>
            </Card>
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            <Pill>All paid</Pill>
            <Pill tone="outline">$95</Pill>
            <Pill tone="ink">$110</Pill>
            <Pill tone="soft" icon="clock">Replies in 1 hr</Pill>
          </div>
        </Section>

        <Section labelledBy="forms-title" tone="soft">
          <SectionHeader id="forms-title" title="Forms" />
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <TextInput label="Business name" placeholder="Smith Plumbing Co" />
            <TextInput label="Email" type="email" placeholder="you@example.com" error="Enter an email like you@example.com" />
            <PhoneInput label="Your mobile" placeholder="400 000 000" hint="We text you when Dave replies." />
            <TextInput label="ABN" inputMode="numeric" placeholder="11 digits" hint="We check it with the ABR." />
            <Textarea label="What needs doing?" placeholder="Kitchen sink is blocked…" containerClassName="md:col-span-2" />
            <Checkbox className="md:col-span-2">
              I understand TradieMate only connects me with an independent tradie and I&apos;ll agree the work and price directly with the tradie.
            </Checkbox>
          </div>
          <div className="mt-12">
            <InteractiveDemos />
          </div>
        </Section>

        <Section labelledBy="money-title">
          <SectionHeader id="money-title" title="Invoices and payments" />
          <div className="mt-8 grid gap-10 md:grid-cols-2">
            <div>
              <LineItems>
                <LineItem name="Call-out fee" detail="1 × $90.00" amount="$90.00" />
                <LineItem name="Labour" detail="1.5 hrs × $95.00" amount="$142.50" />
                <LineItem name="Pipe fitting" detail="1 × $27.50" amount="$27.50" />
              </LineItems>
              <AmountSummary
                className="mt-4"
                lines={[
                  { label: "Subtotal", value: "$260.00" },
                  { label: "GST (10%)", value: "$26.00" },
                ]}
                total="$286.00"
              />
            </div>
            <div className="flex flex-col gap-6">
              <Card tone="surface" shape="mock" className="border border-tm-hairline">
                <PriceLine label="Customer pays" value="$286.00" />
                <PriceLine label="Stripe fee (1.65% + 30c)" value="-$5.02" />
                <PriceLine label="TradieMate fee" value="$0.00" />
                <PriceLine label="Solo, month 1" was="$29.00" value="$14.50" />
              </Card>
              <KeyValueList>
                <KeyValue label="Month 1" value="$14.50" />
                <KeyValue label="Month 4 onwards" value="$29.00" />
                <KeyValue label="You save" value="$43.50" strong />
              </KeyValueList>
              <ScheduleBars
                label="First six months: $14.50 for months 1 to 3, then $29 a month"
                months={[1, 2, 3, 4, 5, 6].map((m) => ({ label: `Month ${m}`, amount: m <= 3 ? 14.5 : 29, display: m <= 3 ? "$14.50" : "$29", discounted: m <= 3 }))}
              />
            </div>
          </div>
        </Section>

        <Section id="pricing" labelledBy="pricing-title" tone="soft">
          <SectionHeader id="pricing-title" title="Pricing" lead="One plan for one tradie. No setup fee and no contract." />
          <div className="mt-12 grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-6">
            <PricingCard
              planLabel="Plan 01"
              name="Free"
              tagline="Try it on a few jobs"
              features={["30 jobs a month", "Invoices with GST", "Card payments through Stripe", "Works offline"]}
              price="$0"
              priceNote="No card needed"
              ctaLabel="Start free"
              ctaHref="#"
            />
            <PricingCard
              featured
              ribbon="Founding price"
              planLabel="Plan 02"
              name="Solo"
              tagline="For tradies working on their own"
              features={["Unlimited jobs and invoices", "Tap to pay on site", "Live arrival time for customers", "Xero sync", "Receipts and tax-time report"]}
              price="$19"
              was="$29"
              priceNote="You save $120 in year one"
              ctaLabel="Claim the founding price"
              ctaHref="#"
            />
          </div>
        </Section>

        <Section id="faq" labelledBy="faq-title">
          <SectionHeader id="faq-title" title="FAQ" />
          <Faq className="mt-8">
            <FaqItem question="Does TradieMate employ tradies or send them to jobs?">
              No. TradieMate is software that connects independent tradies and their customers.
            </FaqItem>
            <FaqItem question="Who holds my customers' money?">Nobody but your bank: payments go through Stripe straight to your account.</FaqItem>
            <FaqItem question="Does it work without signal?">Yes, jobs, invoices and signatures work offline and sync later.</FaqItem>
          </Faq>
        </Section>

        <Section labelledBy="misc-title" tone="soft">
          <SectionHeader id="misc-title" title="Customer pages and odds and ends" />
          <div className="mt-8 grid gap-10 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              <NumberedList
                items={[
                  { title: "See your quote or invoice", body: "Everything Jake has sent you, with GST shown." },
                  { title: "Pay in a tap", body: "Card, Apple Pay or PayID. Money goes straight to Jake." },
                  { title: "Book again", body: "Pick a time and follow Jake's arrival live." },
                ]}
              />
              <Notice>Jake is an independent tradie. TradieMate provides the booking and payment tools.</Notice>
              <Notice tone="danger" title="Police check has expired" icon="alert">
                New bookings are paused until a current one is uploaded.
              </Notice>
              <Notice tone="positive" icon="checkCircle" title="Payment received">
                Receipt sent to sarah@email.com
              </Notice>
            </div>
            <div className="flex flex-col gap-4">
              <ChatBubble meta="Dave's Plumbing · Today 9:02 AM">Hi Sarah, thanks for having me today. Here&apos;s your invoice for the blocked drain.</ChatBubble>
              <ChatBubble direction="outgoing">Paid, thanks Dave!</ChatBubble>
              <LogoRow>
                <LogoTile name="Xero">
                  <span className="text-[15px] font-semibold text-tm-muted">Xero</span>
                </LogoTile>
                <LogoTile name="Stripe">
                  <span className="text-[15px] font-semibold text-tm-muted">Stripe</span>
                </LogoTile>
                <LogoTile name="Apple Pay">
                  <span className="text-[15px] font-semibold text-tm-muted">Apple Pay</span>
                </LogoTile>
              </LogoRow>
              <EmptyState title="No tradies match these filters" body="Try a bigger area or remove a filter." action={<Button variant="secondary" size="sm">Clear filters</Button>} />
            </div>
          </div>
        </Section>
      </main>

      <SiteFooter
        links={[
          { label: "Find a tradie", href: "/marketplace" },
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
