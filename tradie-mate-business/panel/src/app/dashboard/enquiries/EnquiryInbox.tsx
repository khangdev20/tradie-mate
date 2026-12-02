"use client";

import { useState } from "react";
import {
  Avatar,
  ButtonLink,
  DashCard,
  Eyebrow,
  FilterChipCount,
  Icon,
  SampleAction,
  StatusDot,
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
  const selected = visible.find(({ name }) => name === selection) ?? visible[0];

  return (
    <>
      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Enquiry status">
        {filters.map((label) => (
          <FilterChipCount key={label} selected={filter === label} onSelect={() => setFilter(label)}
            count={enquiries.filter((item) => label === "All" || item.status === label).length}>{label}</FilterChipCount>
        ))}
      </div>
      <div className="mt-5 grid items-start gap-8 xl:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
        {visible.length ? (
          <ul aria-label="Enquiries">
            {visible.map((item) => (
              <li key={item.name} className="border-b border-tm-hairline">
                <button type="button" aria-pressed={item.name === selected?.name} onClick={() => setSelection(item.name)}
                  className={cn("flex w-full gap-3 rounded-tm-control px-4 py-3 text-left hover:bg-tm-fill", item.name === selected?.name && "bg-tm-fill", focusRing)}>
                  <Avatar name={item.name} tone="soft" size={28} />
                  <span className="grid min-w-0 flex-1 gap-1">
                    <span className="flex flex-wrap justify-between gap-x-2 text-[13px]">
                      <span className={cn(item.status === "New" ? "font-semibold" : "font-medium")}>{item.name} · {item.suburb}</span>
                      <span className="whitespace-nowrap text-tm-muted">{item.received}</span>
                    </span>
                    <span className="truncate text-[13px] text-tm-muted">{item.work}</span>
                    <span className="flex items-center gap-1.5 text-[13px]">
                      <StatusDot tone={tones[item.status]} />
                      {item.status} · {item.kind}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-6 text-[13px] text-tm-muted">Nothing here. New requests from your site show up in this list.</p>
        )}
        {selected ? (
          <div className="min-w-0">
            <DashCard>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-[16px]! font-semibold tracking-tight">{selected.name}</h2>
                  <p className="mt-0.5 text-tm-small text-tm-muted">{selected.suburb} · {selected.phone}</p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium">
                  <StatusDot tone={tones[selected.status]} />
                  {selected.status}
                </span>
              </div>
              <div className="mt-[18px] border-t border-dashed border-tm-hairline-strong pt-4">
                <Eyebrow className="uppercase">{selected.kind} · {selected.when}</Eyebrow>
                <p className="mt-2 max-w-prose text-[14px]! leading-5!">{selected.message}</p>
                {selected.photos > 0 ? (
                  <div className="mt-4 flex gap-2.5">
                    <span className="sr-only">{selected.photos} attached photos</span>
                    {Array.from({ length: selected.photos }).map((_, index) => (
                      <span key={index} aria-hidden className="h-[84px] w-[112px] rounded-[10px] bg-tm-os-photo" />
                    ))}
                  </div>
                ) : null}
              </div>
              <p className="mt-5 text-[13px] text-tm-muted">
                Came from your site: {enquiries.indexOf(selected) % 2 ? "davesplumbing.com.au" : "daves-plumbing.tradiemate.site"}
              </p>
              {selected.status === "Booked" ? (
                <p className="mt-5 flex items-center gap-2 text-[13px] font-medium text-tm-cta">
                  <Icon name="check" size={16} />
                  In your Jobs. {selected.name.split(" ")[0]} is in your Customers.
                </p>
              ) : (
                <div className="mt-[22px] flex flex-wrap gap-2.5">
                  <ButtonLink href="/dashboard/schedule" size="sm">Add to my jobs</ButtonLink>
                  <ButtonLink href="/dashboard/quotes" size="sm" variant="secondary">Send a quote</ButtonLink>
                  <SampleAction size="sm" variant="secondary">{selected.status === "Replied" ? "Replied" : "Reply by text"}</SampleAction>
                </div>
              )}
            </DashCard>
            <p className="mt-3.5 px-1 text-[13px] leading-[19px] text-tm-muted">
              Not for you? Leave it. Requests with no reply for 3 days are marked closed, and the customer is told.
            </p>
          </div>
        ) : null}
      </div>
    </>
  );
}