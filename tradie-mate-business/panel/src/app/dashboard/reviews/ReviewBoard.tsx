"use client";

import { useRef, useState } from "react";
import {
  Button,
  DashCard,
  FilterChipCount,
  cn,
  focusRing,
} from "@tradiemate/ui";
import { useReviews, useReviewsSummary, useReplyToReview } from "../../../lib/queries/facade";
import { toReviewCard, reviewDistribution, type ReviewCard } from "../../../lib/adapters/wave23";
import { ConfirmDialog } from "../../../components/confirm";
import { EmptyState, ErrorState, LoadingState } from "../../../components/states";
import { LoadMore } from "../../../components/load-more";

const filters = ["All", "Needs a reply"] as const;
type Filter = (typeof filters)[number];

/** Chip without a count — used when the API does not return filter totals (ADR-0045). */
function FilterChip({ children, selected, onSelect }: { children: string; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      data-on={selected}
      className={cn(
        "tm-chip inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-[13px] font-medium whitespace-nowrap transition-colors",
        selected ? "bg-tm-ink text-white" : "bg-tm-fill-button text-tm-ink hover:bg-tm-hairline",
        focusRing,
      )}
    >
      {children}
    </button>
  );
}

export function ReviewBoard() {
  const summary = useReviewsSummary();
  const [tradieFilter, setTradieFilter] = useState<string | null>(null);
  const reviews = useReviews(tradieFilter ?? undefined);
  const [filter, setFilter] = useState<Filter>("All");
  const cards = reviews.items.map(toReviewCard);
  const forFilter = (label: Filter) => cards.filter((r) => label === "All" || !r.reply);
  // Distribution over all reviews when Core sends it (ADR-0042 B1); else the loaded fallback.
  const distribution = summary.data?.distribution ? [...summary.data.distribution] : reviewDistribution(cards);
  const distributionTotal = summary.data?.distribution ? distribution.reduce((a, b) => a + b, 0) : cards.length;
  const byProfile = summary.data?.byProfile ?? [];

  // Single summary card: auto-ask switch stays removed (no API). No empty second card slot.
  return (
    <div className="mt-[22px] grid items-start gap-7 xl:grid-cols-[300px_minmax(0,1fr)]">
      <div className="min-w-0">
        <DashCard>
          {summary.isLoading ? <LoadingState label="Loading reviews" rows={2} /> : summary.error ? (
            <ErrorState message={summary.error.message} onRetry={() => summary.refetch()} />
          ) : summary.data ? (
            <>
              <div className="flex items-baseline gap-2.5">
                <strong className="text-[24px]! font-semibold leading-none tracking-[-0.4px]">
                  {summary.data.averageRating == null ? "–" : summary.data.averageRating.toFixed(1)}
                </strong>
                <span className="text-[13px] text-tm-muted">out of 5 · {summary.data.count} reviews</span>
              </div>
              <ol aria-label="Review ratings (all reviews)" className="mt-4">
                {distribution.map((count, index) => (
                  <li key={index} className="grid min-h-6 grid-cols-[22px_1fr_20px] items-center gap-2.5 text-[13px] text-tm-muted">
                    <span>{5 - index}<span className="sr-only"> stars</span></span>
                    <span aria-hidden className="h-2 overflow-hidden rounded bg-tm-os-photo">
                      <span className="block h-full bg-tm-cta" style={{ width: `${distributionTotal ? (count / distributionTotal) * 100 : 0}%` }} />
                    </span>
                    <span className="text-right">{count}</span>
                  </li>
                ))}
              </ol>
              {summary.data?.distribution ? null : (
                <p className="mt-2 text-[12px] text-tm-muted">Distribution from the loaded reviews only.</p>
              )}
              {byProfile.length ? (
                <div className="mt-4 border-t border-dashed border-tm-hairline-strong pt-3">
                  <h3 className="text-[12px]! font-semibold uppercase tracking-wide text-tm-muted">By tradie</h3>
                  <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Filter reviews by tradie">
                    {/* byProfile counts come from the API summary — safe to show. */}
                    <FilterChipCount count={summary.data.count} selected={tradieFilter === null} onSelect={() => setTradieFilter(null)}>Everyone</FilterChipCount>
                    {byProfile.map((p) => (
                      <FilterChipCount key={p.profileId} count={p.count} selected={tradieFilter === p.profileId} onSelect={() => setTradieFilter(p.profileId)}>{p.name}</FilterChipCount>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          ) : null}
        </DashCard>
      </div>
      <div className="min-w-0">
        {reviews.error && <ErrorState message={reviews.error.message} onRetry={() => reviews.refetch()} />}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Review filters">
          {filters.map((label) => (
            <FilterChip key={label} selected={label === filter} onSelect={() => setFilter(label)}>{label}</FilterChip>
          ))}
        </div>
        <div className="mt-2">
          {forFilter(filter).map((review) => <ReviewItem key={review.id} review={review} />)}
          {!reviews.isLoading && !forFilter(filter).length ? (
            <EmptyState title="No reviews here yet." message="Reviews from your customers show up in this list." />
          ) : null}
        </div>
        {reviews.data ? (
          <LoadMore loaded={cards.length} noun="reviews" hasMore={!!reviews.hasNextPage}
            loading={reviews.isFetchingNextPage} onLoadMore={() => { void reviews.fetchNextPage(); }} />
        ) : null}
      </div>
    </div>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`${value} out of 5 stars`} className="text-[13px] tracking-[2px] text-tm-os-tag-amber-dot">
      <span aria-hidden>{"★".repeat(value)}<span className="text-tm-os-control-line">{"★".repeat(5 - value)}</span></span>
    </span>
  );
}

function ReviewItem({ review }: { review: ReviewCard }) {
  const reply = useReplyToReview();
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const intentKey = useRef("");
  return (
    <article className="border-b border-tm-hairline px-1 py-3">
      <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
        <h2 className="text-[13px]! font-semibold">{review.name}</h2>
        <span className="text-tm-muted">{review.date}</span>
      </div>
      {(review.jobTitle || review.suburb || review.tradie) ? (
        <p className="mt-0.5 text-[12px] text-tm-muted">
          {[review.jobTitle, review.suburb].filter(Boolean).join(" · ")}
          {review.tradie ? `${review.jobTitle || review.suburb ? " · " : ""}Tradie: ${review.tradie}` : ""}
        </p>
      ) : null}
      <div className="mt-1"><Stars value={review.rating} /></div>
      <blockquote className="mt-1.5 text-[13px] leading-[19px]">{review.quote}</blockquote>
      {review.reply ? (
        <p className="mt-2.5 border-l-[3px] border-tm-cta py-0.5 pl-3.5 text-[13px] leading-[21px]">
          <strong className="font-semibold">Your reply.</strong> {review.reply}
        </p>
      ) : (
        <Button size="sm" variant="secondary" className="mt-2.5" aria-label={`Reply to ${review.name}`}
          onClick={() => { intentKey.current = crypto.randomUUID(); setDraft(""); setWriting(true); }}>Reply</Button>
      )}
      {reply.error && <p role="alert" className="mt-2 text-[13px] text-tm-danger-text">{reply.error.message}</p>}
      <ConfirmDialog
        open={writing}
        title="Post this reply?"
        confirmLabel="Post reply"
        pending={reply.isPending}
        onCancel={() => setWriting(false)}
        onConfirm={() => reply.mutate({ id: review.id, reply: draft.trim(), idempotencyKey: intentKey.current }, { onSuccess: () => setWriting(false) })}
      >
        <label className="block">
          <span className="sr-only">Reply to {review.name}</span>
          <textarea
            aria-label={`Reply to ${review.name}`}
            placeholder="Write a short, friendly reply"
            rows={2}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className={cn("tm-input tm-textarea min-h-[72px] w-full", focusRing)}
          />
        </label>
        Your reply is public on your website and profile, next to {review.name}&apos;s review.
      </ConfirmDialog>
    </article>
  );
}