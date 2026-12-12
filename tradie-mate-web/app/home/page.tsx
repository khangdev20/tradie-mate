// Customer home page — prototype UI only (no API wiring).
// Design: design/Home.dc.html. Built from src/components/ds.
import type { Metadata } from "next";
import { Button, ButtonLink, Card, Icon, ListGroup, ListRow, StatusText } from "@/components/ds";

export const metadata: Metadata = {
  title: "Your jobs | TradieMate",
  description: "Your quotes, invoices and past jobs with your tradie, in one place.",
};

const PAST_JOBS = [
  { title: "Leaking tap", meta: "14 Sep · Paid", amount: "$308.00" },
  { title: "Hot water service", meta: "2 Jun · Paid", amount: "$594.00" },
  { title: "Tap washer", meta: "11 Feb · Paid", amount: "$132.00" },
];

export default function CustomerHomePage() {
  return (
    <main id="main" className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col bg-tm-canvas px-5 py-9 text-tm-ink sm:px-8">
      <p className="text-[14px] text-tm-muted">Jake Morgan · Plumber</p>
      <h1 className="mt-1.5 text-[36px] leading-tight font-semibold tracking-[-1px]">Hi Sarah</h1>

      {/* Invoice to pay */}
      <Card tone="fill" shape="panel" className="mt-6 gap-0">
        <StatusText tone="warning">Invoice to pay</StatusText>
        <p className="mt-2 text-[48px] leading-none font-semibold tracking-[-1.6px] tabular-nums">$286.00</p>
        <p className="mt-3 text-tm-body font-medium">Blocked drain, Kitchen</p>
        <p className="mt-0.5 text-[14px] text-tm-muted">23 Nov · includes GST $26.00</p>
        <ButtonLink href="/pay" size="lg" fullWidth className="mt-5">
          Pay now
        </ButtonLink>
        <Button variant="secondary" fullWidth className="mt-2.5 min-h-12">
          View invoice
        </Button>
      </Card>

      {/* Past jobs */}
      <div className="mt-7">
        <p className="mb-1 text-[14px] text-tm-muted">Past jobs</p>
        <ListGroup label="Past jobs" topDivider={false}>
          {PAST_JOBS.map((j) => (
            <ListRow
              key={j.title}
              size="lg"
              leading={
                <span aria-hidden className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-tm-fill text-tm-ink">
                  <Icon name="check" size={22} />
                </span>
              }
              title={j.title}
              subtitle={j.meta}
              trailing={<span className="text-tm-body font-medium tabular-nums">{j.amount}</span>}
            />
          ))}
        </ListGroup>
      </div>

      <div className="mt-auto flex gap-3 pt-10">
        <Button variant="secondary" size="lg" fullWidth icon="phone">
          Call Jake
        </Button>
      </div>
    </main>
  );
}
