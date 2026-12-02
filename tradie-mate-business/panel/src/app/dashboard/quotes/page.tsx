import {
  CardHeading,
  DashboardPage,
  MetricCards,
  SampleAction,
  TextLink,
  ButtonLink,
  cn,
} from "@tradiemate/ui";
import { editorHref } from "../_links";
import {
  quoteMetrics,
  quotesFastReplies,
  quotesLost,
  quotesOpened,
  quotesUnopened,
  quotesWon,
  type QuoteSample,
} from "../_data/quotes";

export const metadata = { title: "Quotes" };

const NOTE_TONE = { up: "text-tm-cta", down: "text-tm-danger-text" } as const;

export default function QuotesPage() {
  return (
    <DashboardPage currentHref="/dashboard/quotes" title="Quotes" lead="Every price you have sent, and who still has to say yes."
      actions={<><ButtonLink href={editorHref} variant="secondary" size="sm">Price list</ButtonLink><SampleAction size="sm">New quote</SampleAction></>}>
      <div className="mt-[22px]">
        <MetricCards items={quoteMetrics.map(({ label, value, note, noteTone }) => ({
          label,
          value,
          note: noteTone ? <span className={NOTE_TONE[noteTone]}>{note}</span> : note,
        }))} />
      </div>
      <div className="mt-[22px] grid items-start gap-[18px] lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_340px]">
        <section className="min-w-0">
          <CardHeading>Not opened <span className="font-normal text-tm-muted">2</span></CardHeading>
          <div className="mt-2.5 space-y-2.5">
            {quotesUnopened.map((quote) => <QuoteCard key={quote.name} quote={quote} />)}
          </div>
          <div className="tm-metric mt-[18px] rounded-tm-card border border-tm-hairline bg-tm-surface px-5 py-[18px]">
            <h2 className="text-[13px]! font-semibold">Fast replies win</h2>
            <p className="mt-0.5 mb-2 text-[13px] text-tm-muted">Share of quotes won, by how fast you first replied (last 90 days)</p>
            {quotesFastReplies.map(({ label, share, color }) => (
              <div key={label} className="flex min-h-[30px] items-center gap-2.5 text-[13px]">
                <span className="w-[120px] shrink-0">{label}</span>
                <span aria-hidden className="h-3 min-w-0 flex-1 overflow-hidden rounded-[5px] bg-tm-hairline">
                  <span className={cn("block h-full", color)} style={{ width: `${share}%` }} />
                </span>
                <span className="w-10 shrink-0 text-right font-semibold tabular-nums">{share}%</span>
              </div>
            ))}
          </div>
        </section>
        <section className="min-w-0">
          <div className="flex min-h-9 flex-wrap items-center justify-between gap-1">
            <CardHeading>Opened <span className="font-normal text-tm-muted">5</span></CardHeading>
            <SampleAction size="sm">Nudge the 4 older than 5 days</SampleAction>
          </div>
          <div className="mt-2.5 space-y-2.5">
            {quotesOpened.map((quote) => <QuoteCard key={quote.name} quote={quote} />)}
          </div>
        </section>
        <div className="flex min-w-0 flex-col gap-3.5">
          <div className="tm-metric rounded-tm-card border border-tm-hairline bg-tm-surface px-5 py-[18px]">
            <h2 className="text-[13px]! font-semibold">Won this month</h2>
            <p className="mt-0.5 text-[13px] text-tm-muted">7 quotes · $9,320.00</p>
            <div className="mt-2">
              {quotesWon.map(([label, amount]) => (
                <div key={label} className="flex min-h-9 items-center justify-between gap-2 border-b border-dashed border-tm-hairline text-[13px]">
                  <span className="min-w-0 truncate">{label}</span>
                  <span className="shrink-0 tabular-nums">{amount}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="tm-metric rounded-tm-card border border-tm-hairline bg-tm-surface px-5 py-[18px]">
            <h2 className="text-[13px]! font-semibold">Why you lost 6</h2>
            <div className="mt-2">
              {quotesLost.map(({ label, count, share }) => (
                <div key={label} className="flex min-h-[30px] items-center gap-2.5 text-[13px]">
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  <span aria-hidden className="h-2.5 w-[90px] shrink-0 overflow-hidden rounded-[5px] bg-tm-hairline">
                    <span className="block h-full bg-tm-danger-text" style={{ width: `${share}%` }} />
                  </span>
                  <span className="w-4 shrink-0 text-right tabular-nums">{count}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[13px] leading-[19px] text-tm-muted">All 3 lost on price were over $3,000. Try offering a payment plan on big jobs.</p>
          </div>
        </div>
      </div>
    </DashboardPage>
  );
}

function QuoteTag({ tone, children }: { tone: "warning" | "neutral" | "positive"; children: string }) {
  const toneClass = {
    warning: "bg-tm-warn-tint text-tm-os-tag-amber-text",
    neutral: "bg-tm-fill-soft text-tm-os-tag-neutral-text",
    positive: "bg-tm-os-tag-green-bg text-tm-forest",
  }[tone];
  return <span className={cn("inline-flex h-[22px] items-center whitespace-nowrap rounded-full px-2 text-[12px] font-medium", toneClass)}>{children}</span>;
}

function QuoteCard({ quote }: { quote: QuoteSample }) {
  return (
    <div className="rounded-[14px] border border-tm-hairline bg-tm-surface px-4 py-3.5">
      <div className="flex justify-between gap-2.5">
        <div className="min-w-0">
          <h3 className="truncate text-[13px]! font-medium">{quote.name}</h3>
          <p className="mt-0.5 truncate text-[13px] text-tm-muted">{quote.job}</p>
        </div>
        <span className="shrink-0 text-[13px] font-semibold tabular-nums">{quote.amount}</span>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <QuoteTag tone={quote.ageTone}>{quote.age}</QuoteTag>
        <QuoteTag tone={quote.statusTone}>{quote.status}</QuoteTag>
      </div>
      {quote.note ? <p className="mt-2 text-[13px] text-tm-muted">{quote.note}</p> : null}
      {quote.name === "Tom Ridley" ? <TextLink href="/dashboard/customers">View customer</TextLink> : null}
    </div>
  );
}