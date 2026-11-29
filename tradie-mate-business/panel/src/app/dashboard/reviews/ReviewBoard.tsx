"use client";

import { useState } from "react";
import {
  DashCard,
  DashSwitch,
  DashTextarea,
  Eyebrow,
  FilterChipCount,
  Meter,
  Avatar,
  Button,
  Rating,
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
    <div className="mt-6 grid items-start gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
      <div className="space-y-4">
        <DashCard>
          <div className="flex items-baseline gap-2"><strong className="text-4xl font-semibold">4.8</strong><span className="text-tm-muted">out of 5 · 12 reviews</span></div>
          <ol aria-label="Review ratings" className="mt-4 space-y-2">
            {[10, 2, 0, 0, 0].map((count, index) => (
              <li key={index} className="grid grid-cols-[58px_1fr_20px] items-center gap-2 text-[13px]">
                <span>{5 - index} stars</span><Meter value={count} max={10} /><span className="text-right">{count}</span>
              </li>
            ))}
          </ol>
        </DashCard>
        <DashCard>
          <Eyebrow>ASK AUTOMATICALLY</Eyebrow>
          <div className="mt-2 flex items-center justify-between gap-3">
            <h2 className="font-medium">Text a review request 2 days after a paid invoice</h2>
            <DashSwitch checked={auto} onChange={setAuto} label="Text a review request 2 days after a paid invoice" />
          </div>
          <p className="mt-2 text-[13px] text-tm-muted">Only customers who paid. We never ask the same person twice in 90 days.</p>
        </DashCard>
      </div>
      <div>
        <div className="mb-2 flex flex-wrap gap-2" role="group" aria-label="Review filters">
          {filters.map((label) => <FilterChipCount key={label} count={forFilter(label).length} selected={label === filter} onSelect={() => setFilter(label)}>{label}</FilterChipCount>)}
        </div>
        {forFilter(filter).map((review) => <ReviewItem key={review.name} review={review} reply={replyFor(review)}
          onReply={(reply) => setReplies({ ...replies, [review.name]: reply })} />)}
      </div>
    </div>
  );
}

function ReviewItem({ review, reply, onReply }: { review: Review; reply: string; onReply: (value: string) => void }) {
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  return (
    <article className="border-b border-tm-hairline py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Avatar name={review.name} size={40} tone="soft" />
          <div><h2 className="font-semibold">{review.name}</h2><p className="text-[13px] text-tm-muted">{review.suburb} · {review.date}</p></div>
        </div>
        <div className="text-right">
          <Rating value={review.rating} stars />
          <p className="text-[13px] text-tm-muted">{review.job} · {review.tradie}</p>
        </div>
      </div>
      <blockquote className="mt-2 text-tm-small">{review.quote}</blockquote>
      {reply ? <p className="mt-3 rounded-lg bg-tm-fill px-3 py-2 text-[13px] text-tm-muted"><strong className="font-semibold text-tm-ink">Your reply.</strong> {reply}</p>
        : writing ? (
          <form className="mt-3 space-y-2" onSubmit={(event) => { event.preventDefault(); if (draft.trim()) { onReply(draft.trim()); setWriting(false); } }}>
            <DashTextarea label={`Reply to ${review.name}`} value={draft} onChange={(event) => setDraft(event.target.value)} required />
            <Button type="submit" size="sm">Save sample reply</Button>{" "}<Button variant="text" size="sm" onClick={() => setWriting(false)}>Cancel</Button>
          </form>
        ) : <Button size="sm" variant="text" className="mt-1" aria-label={`Reply to ${review.name}`} onClick={() => setWriting(true)}>Reply</Button>}
    </article>
  );
}
