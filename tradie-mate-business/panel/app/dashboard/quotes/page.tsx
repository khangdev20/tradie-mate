'use client'

import { useRef, useState } from "react";
import {
  CardHeading,
  DashboardPage,
  MetricCards,
  SampleAction,
  ButtonLink,
  Button,
  TextLink,
  cn,
} from "@tradiemate/ui";
import { editorHref } from "../_links";
import { useQuotes, useQuotesSummary, useNudgeQuotes } from "../../../lib/queries/facade";
import { quoteMetrics, quoteWon, toQuoteCard, type QuoteCard } from "../../../lib/adapters/wave23";
import { ConfirmDialog } from "../../../components/confirm";
import { ErrorState, LoadingState } from "../../../components/states";
import { LoadMore } from "../../../components/load-more";

/** Revenue-style deltas: decrease is bad → danger. Words stay in the note. */
const NOTE_TONE = { positive: "text-tm-cta", warning: "text-tm-danger-text" } as const;

export default function QuotesPage() {
  const summary = useQuotesSummary();
  const quotes = useQuotes();
  const nudge = useNudgeQuotes();
  const [confirming, setConfirming] = useState(false);
  const intentKey = useRef("");
  const cards = quotes.items.map(toQuoteCard);
  const won = summary.data ? quoteWon(summary.data) : null;
  // Core counts exactly who a nudge would text (ADR-0042 D6). Older Core omits it.
  const eligible = summary.data?.nudgeEligibleCount;
  const unopened = cards.filter((c) => c.state === "notOpened");
  const opened = cards.filter((c) => c.state === "opened");
  const wonCards = cards.filter((c) => c.state === "accepted");
  const lost = cards.filter((c) => c.state === "declined" || c.state === "expired");
  const canNudge = eligible === undefined ? opened.length + unopened.length > 0 : eligible > 0;

  return (
    <DashboardPage currentHref="/dashboard/quotes" title="Quotes" lead="Every price you have sent, and who still has to say yes."
      actions={<><ButtonLink href={editorHref} variant="secondary" size="sm">Price list</ButtonLink><SampleAction size="sm">New quote</SampleAction></>}>
      {summary.isLoading && <LoadingState label="Loading quotes" rows={2} />}
      {summary.error && <ErrorState message={summary.error.message} onRetry={() => summary.refetch()} />}
      {summary.data && (
        <div className="mt-[22px]">
          <MetricCards items={quoteMetrics(summary.data).map(({ label, value, note, noteTone }) => ({
            label,
            value,
            note: noteTone && note ? <span className={NOTE_TONE[noteTone]}>{note}</span> : note ?? null,
          }))} />
        </div>
      )}
      {quotes.error && <ErrorState message={quotes.error.message} onRetry={() => quotes.refetch()} />}
      {nudge.error && <ErrorState message={nudge.error.message} />}
      {/* 2-col body: Fast replies / Why you lost stay removed (no API). Won this month uses the single metric card from 3a9ca77. */}
      <div className="mt-[22px] grid items-start gap-[18px] lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_340px]">
        <section className="min-w-0">
          <CardHeading>Not opened <span className="font-normal text-tm-muted">{unopened.length}</span></CardHeading>
          <div className="mt-2.5 space-y-2.5">
            {unopened.map((quote) => <QuoteCardView key={quote.id} quote={quote} />)}
            {!unopened.length && <p className="text-[13px] text-tm-muted">Nothing waiting to be opened.</p>}
          </div>
        </section>
        <section className="min-w-0">
          <div className="flex min-h-9 flex-wrap items-center justify-between gap-1">
            <CardHeading>Opened <span className="font-normal text-tm-muted">{opened.length}</span></CardHeading>
            <Button size="sm" variant="secondary" disabled={nudge.isPending || !canNudge}
              onClick={() => { intentKey.current = crypto.randomUUID(); setConfirming(true); }}>
              Nudge open quotes
            </Button>
          </div>
          <div className="mt-2.5 space-y-2.5">
            {opened.map((quote) => <QuoteCardView key={quote.id} quote={quote} />)}
            {!opened.length && <p className="text-[13px] text-tm-muted">No opened quotes waiting on a yes.</p>}
          </div>
        </section>
        <div className="flex min-w-0 flex-col gap-3.5">
          {won && won.count > 0 ? (
            <div className="tm-metric rounded-tm-card border border-tm-hairline bg-tm-surface px-5 py-[18px]" aria-labelledby="won-this-month">
              <h2 id="won-this-month" className="text-[13px]! font-semibold">Won this month</h2>
              <p className="mt-0.5 text-[13px] text-tm-muted">{won.count} quotes · {won.total}</p>
              <div className="mt-2">
                {won.items.map((w) => (
                  <div key={w.id} className="border-b border-dashed border-tm-hairline py-1.5 text-[13px]">
                    <div className="flex min-h-9 items-center justify-between gap-2">
                      <span className="min-w-0 truncate">{w.name}</span>
                      <span className="shrink-0 tabular-nums">{w.amount}</span>
                    </div>
                    {w.jobTitle ? <p className="truncate text-[12px] text-tm-muted">{w.jobTitle}</p> : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <section className="min-w-0">
            <CardHeading>Won <span className="font-normal text-tm-muted">{wonCards.length}</span></CardHeading>
            <div className="mt-2.5 space-y-2.5">{wonCards.map((q) => <QuoteCardView key={q.id} quote={q} />)}</div>
          </section>
          <section className="min-w-0">
            <CardHeading>Lost / expired <span className="font-normal text-tm-muted">{lost.length}</span></CardHeading>
            <div className="mt-2.5 space-y-2.5">{lost.map((q) => <QuoteCardView key={q.id} quote={q} />)}</div>
          </section>
        </div>
      </div>
      {quotes.data ? (
        <LoadMore loaded={cards.length} noun="quotes" hasMore={!!quotes.hasNextPage}
          loading={quotes.isFetchingNextPage} onLoadMore={() => { void quotes.fetchNextPage(); }} />
      ) : null}
      <ConfirmDialog
        open={confirming}
        title="Nudge open quotes?"
        confirmLabel="Send nudges"
        pending={nudge.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={() => nudge.mutate({ idempotencyKey: intentKey.current }, { onSuccess: () => setConfirming(false) })}
      >
        {eligible === undefined ? (
          <>We&apos;ll text a reminder to customers whose quote was sent more than 3 days ago and has no answer, up to 20.</>
        ) : (
          <>We&apos;ll text a reminder to <strong>{eligible} customer{eligible === 1 ? "" : "s"}</strong> whose quote was sent more than 3 days ago and has no answer.</>
        )}
      </ConfirmDialog>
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

function QuoteCardView({ quote }: { quote: QuoteCard }) {
  const jobLine = [quote.jobTitle, quote.suburb].filter(Boolean).join(" · ");
  return (
    <div className="rounded-tm-card border border-tm-hairline bg-tm-surface px-4 py-3.5">
      <div className="flex justify-between gap-2.5">
        <div className="min-w-0">
          <h3 className="truncate text-[13px]! font-medium">{quote.name}</h3>
          {jobLine ? <p className="mt-0.5 truncate text-[12px] text-tm-muted">{jobLine}</p> : null}
        </div>
        <span className="shrink-0 text-[13px] font-semibold tabular-nums">{quote.amount}</span>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <QuoteTag tone={quote.ageTone}>{quote.age}</QuoteTag>
        <QuoteTag tone={quote.statusTone}>{quote.status}</QuoteTag>
        {quote.customerId ? (
          <span className="ml-auto">
            <TextLink href={`/dashboard/customers?customer=${quote.customerId}`}>
              View customer<span className="sr-only"> {quote.name}</span>
            </TextLink>
          </span>
        ) : null}
      </div>
    </div>
  );
}
