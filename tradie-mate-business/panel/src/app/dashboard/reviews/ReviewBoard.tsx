"use client";

import { useState } from "react";
import {
  Button,
  DashCard,
  DashSwitch,
  Eyebrow,
  FilterChipCount,
  cn,
  focusRing,
} from "@tradiemate/ui";
import { reviews } from "../_data/reviews";

const filters = ["All", "Needs a reply", "Dave", "Minh"] as const;
type Filter = (typeof filters)[number];
type Review = (typeof reviews)[number];

export function ReviewBoard() {
  const [auto, setAuto] = useState(true);
  const [filter, setFilter] = useState<Filter>("All");
  const [replies, setReplies] = useState<Record<string, string>>({});
  const replyFor = (review: Review) => replies[review.name] ?? review.reply;
  const forFilter = (label: Filter) => reviews.filter((review) =>
    label === "All" || (label === "Needs a reply" ? !replyFor(review) : review.tradie === label));
  return (
    <div className="mt-[22px] grid items-start gap-7 xl:grid-cols-[300px_minmax(0,1fr)]">
      <div className="space-y-4">
        <DashCard>
          <div className="flex items-baseline gap-2.5">
            <strong className="text-[24px]! font-semibold leading-none tracking-[-0.4px]">4.8</strong>
            <span className="text-[13px] text-tm-muted">out of 5 · 12 reviews</span>
          </div>
          <ol aria-label="Review ratings" className="mt-4">
            {[10, 2, 0, 0, 0].map((count, index) => (
              <li key={index} className="grid min-h-6 grid-cols-[22px_1fr_20px] items-center gap-2.5 text-[13px] text-tm-muted">
                <span>{5 - index}<span className="sr-only"> stars</span></span>
                <span aria-hidden className="h-2 overflow-hidden rounded bg-tm-os-photo">
                  <span className="block h-full bg-tm-cta" style={{ width: `${(count / 12) * 100}%` }} />
                </span>
                <span className="text-right">{count}</span>
              </li>
            ))}
          </ol>
        </DashCard>
        <DashCard>
          <Eyebrow>ASK AUTOMATICALLY</Eyebrow>
          <div className="mt-3 flex items-center justify-between gap-3">
            <h2 className="text-[13px]! font-medium leading-[18px]!">Text a review request 2 days after a paid invoice</h2>
            <DashSwitch checked={auto} onChange={setAuto} label="Text a review request 2 days after a paid invoice" />
          </div>
          <p className="mt-2.5 text-[13px] leading-[19px] text-tm-muted">Only customers who paid. We never ask the same person twice in 90 days.</p>
        </DashCard>
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Review filters">
          {filters.map((label) => <FilterChipCount key={label} count={forFilter(label).length} selected={label === filter} onSelect={() => setFilter(label)}>{label}</FilterChipCount>)}
        </div>
        <div className="mt-2">
          {forFilter(filter).map((review) => <ReviewItem key={review.name} review={review} reply={replyFor(review)}
            onReply={(reply) => setReplies({ ...replies, [review.name]: reply })} />)}
        </div>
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

function ReviewItem({ review, reply, onReply }: { review: Review; reply: string; onReply: (value: string) => void }) {
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  return (
    <article className="border-b border-tm-hairline px-1 py-3">
      <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
        <h2 className="text-[13px]! font-semibold">{review.name}</h2>
        <span className="text-tm-muted">{review.suburb} · {review.date}</span>
        <span className="ml-auto text-tm-muted">{review.job} · {review.tradie}</span>
      </div>
      <div className="mt-1"><Stars value={review.rating} /></div>
      <blockquote className="mt-1.5 text-[13px] leading-[19px]">{review.quote}</blockquote>
      {reply ? (
        <p className="mt-2.5 border-l-[3px] border-tm-cta py-0.5 pl-3.5 text-[13px] leading-[21px]">
          <strong className="font-semibold">Your reply.</strong> {reply}
        </p>
      ) : writing ? (
        <form className="mt-2.5" onSubmit={(event) => { event.preventDefault(); onReply(draft.trim() || "Thanks for your review."); setWriting(false); }}>
          <textarea
            aria-label={`Reply to ${review.name}`}
            placeholder="Write a short, friendly reply"
            rows={2}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className={cn("tm-input tm-textarea min-h-[72px] w-full", focusRing)}
          />
          <div className="mt-2 flex gap-2">
            <Button type="submit" size="sm">Post reply</Button>
            <Button variant="secondary" size="sm" onClick={() => setWriting(false)}>Cancel</Button>
          </div>
        </form>
      ) : (
        <Button size="sm" variant="secondary" className="mt-2.5" aria-label={`Reply to ${review.name}`} onClick={() => setWriting(true)}>Reply</Button>
      )}
    </article>
  );
}