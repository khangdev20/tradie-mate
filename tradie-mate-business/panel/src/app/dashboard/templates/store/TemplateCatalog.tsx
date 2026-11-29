"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
  DashCard,
  Segmented,
  TemplateThumbnail,
  Button,
  Pill,
  StatusText,
  cn,
  focusRing,
} from "@tradiemate/ui";
import { templates, trades, type Trade } from "../../_data/templates";

const tiers = ["All", "Free", "Paid", "Yours"] as const;
type Tier = (typeof tiers)[number];

export function TemplateCatalog() {
  const [trade, setTrade] = useState<Trade>("All trades");
  const [tier, setTier] = useState<Tier>("All");
  const allTradesButton = useRef<HTMLButtonElement>(null);
  const visible = templates.filter((template) =>
    (trade === "All trades" || template.trades.includes(trade) || template.trades.includes("All trades")) &&
    (tier === "All" || (tier === "Yours" ? template.owned : template.tier === tier.toLowerCase())));

  function resetFilters() {
    setTrade("All trades");
    setTier("All");
    allTradesButton.current?.focus();
  }

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by trade">
          {trades.map((label) => (
            <button key={label} ref={label === "All trades" ? allTradesButton : undefined} type="button" aria-pressed={trade === label} onClick={() => setTrade(label)}
              className={cn("min-h-11 rounded-full px-3 text-[13px] font-medium", trade === label ? "bg-tm-ink text-tm-surface" : "bg-tm-fill-button", focusRing)}>{label}</button>
          ))}
        </div>
        <Segmented label="Template ownership" options={tiers.map((label) => ({ label, value: label }))} value={tier} onChange={setTier} />
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {!visible.length ? (
          <DashCard className="col-span-full py-12 text-center">
            <div role="status">
              <h2 className="text-tm-body font-semibold">No templates for this trade yet</h2>
              <p className="mt-1 text-tm-small text-tm-muted">The free templates work for every trade.</p>
            </div>
            <Button size="sm" variant="secondary" className="mt-3.5 motion-reduce:transition-none" onClick={resetFilters}>Show all templates</Button>
          </DashCard>
        ) : null}
        {visible.map((template) => {
          const content = (
            <>
              <TemplateThumbnail kind={template.id} />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-1">
                <h2 className="text-tm-body font-semibold">{template.name}</h2>
                {template.current || template.badge === "Yours" ? <StatusText>{template.badge}</StatusText> : <Pill tone="outline" className="px-2! py-1!">{template.badge}</Pill>}
              </div>
              <p className="mt-1 text-[13px] text-tm-muted">{template.description}</p>
            </>
          );
          return template.id === "harbour" ? (
            <Link key={template.id} href="/dashboard/templates/preview" className={cn("block rounded-tm-card border border-tm-hairline bg-tm-surface p-3 hover:border-tm-cta", focusRing)}>
              {content}<span className="sr-only">Preview Harbour</span>
            </Link>
          ) : (
            <DashCard key={template.id} as="article" tone="outline" className={cn("bg-tm-surface! p-3!", template.current && "border-tm-cta!")} >{content}</DashCard>
          );
        })}
      </div>
    </div>
  );
}
