"use client";

import { useState } from "react";
import {
  DashCard,
  DashboardNote,
  Eyebrow,
  FilterChipCount,
  SampleAction,
  Avatar,
  ButtonLink,
  Icon,
  StatusText,
  cn,
  focusRing,
  type StatusTone,
} from "@tradiemate/ui";
import { enquiries } from "../_data/enquiries";

const filters = ["All", "New", "Replied", "Quoted", "Booked"] as const;
const tones: Record<Exclude<(typeof filters)[number], "All">, StatusTone> = {
  New: "positive", Replied: "neutral", Quoted: "warning", Booked: "positive",
};

export function EnquiryInbox() {
  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const [selection, setSelection] = useState<string>(enquiries[0].name);
  const visible = enquiries.filter((item) => filter === "All" || item.status === filter);
  const selected = visible.find(({ name }) => name === selection) ?? visible[0]!;

  return (
    <>
      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Enquiry status">
        {filters.map((label) => (
          <FilterChipCount key={label} selected={filter === label} onSelect={() => setFilter(label)}
            count={enquiries.filter((item) => label === "All" || item.status === label).length}>{label}</FilterChipCount>
        ))}
      </div>
      <div className="mt-5 grid items-start gap-6 xl:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
        <ul aria-label="Enquiries">
          {visible.map((item) => (
            <li key={item.name} className="border-b border-tm-hairline">
              <button type="button" aria-pressed={item.name === selected.name} onClick={() => setSelection(item.name)}
                className={cn("flex w-full gap-3 rounded-tm-control px-3 py-3 text-left hover:bg-tm-fill", item.name === selected.name && "bg-tm-fill", focusRing)}>
                <Avatar name={item.name} tone="soft" size={40} className="bg-tm-surface!" />
                <span className="grid flex-1 gap-1">
                  <span className="flex flex-wrap justify-between gap-x-2 text-[13px] text-tm-muted">
                    <span><strong className="font-semibold text-tm-ink">{item.name}</strong> · {item.suburb}</span>
                    <span>{item.received}</span>
                  </span>
                  <span className="text-tm-small font-medium">{item.work}</span>
                  <StatusText tone={tones[item.status]} emphasis="quiet">{item.status} · {item.kind}</StatusText>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="space-y-4">
          <DashCard className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-2xl font-semibold tracking-tight">{selected.name}</h2>
                <p className="text-tm-small text-tm-muted">{selected.suburb} · {selected.phone}</p>
              </div>
              <StatusText tone={tones[selected.status]} className="rounded-full bg-tm-surface px-3 py-1">{selected.status}</StatusText>
            </div>
            <div className="border-y border-dashed border-tm-hairline-strong py-4">
              <Eyebrow className="uppercase">{selected.kind} · {selected.when}</Eyebrow>
              <p className="mt-2 max-w-prose text-tm-small">{selected.message}</p>
              {selected.photos > 0 ? <p className="mt-3 flex items-center gap-2 text-[13px] text-tm-muted"><Icon name="image" size={16} />{selected.photos} attached photos</p> : null}
            </div>
            <p className="text-[13px] text-tm-muted">Came from your site: daves-plumbing.tradiemate.site</p>
            <div className="flex flex-wrap gap-2">
              <ButtonLink href="/dashboard/schedule" size="sm">Add to my jobs</ButtonLink>
              <ButtonLink href="/dashboard/quotes" size="sm" variant="secondary">Send a quote</ButtonLink>
              <SampleAction size="sm" variant="outline">Reply by text</SampleAction>
            </div>
          </DashCard>
          <DashboardNote>Not for you? Leave it. Requests with no reply for 3 days are marked closed, and the customer is told.</DashboardNote>
        </div>
      </div>
    </>
  );
}
