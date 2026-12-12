"use client";

import { useMemo, useRef, useState } from "react";
import {
  DashCard,
  Segmented,
  Button,
  Pill,
  StatusText,
  cn,
  focusRing,
} from "@tradiemate/ui";
import { useTemplates } from "../../../../lib/queries/website";
import { toTemplateCard, type TemplateCard } from "../../../../lib/adapters/website";
import { ErrorState, LoadingState } from "../../../../components/states";

const tiers = ["All", "Free", "Paid", "Yours"] as const;
type Tier = (typeof tiers)[number];

export function TemplateCatalog() {
  const templates = useTemplates();
  const cards = useMemo(() => (templates.data?.templates ?? []).map(toTemplateCard), [templates.data]);
  // Trade chips are built from the templates the API returns, never a fixed list.
  const trades = useMemo(() => ["All trades", ...Array.from(new Set(cards.flatMap((c) => c.trades))).sort()], [cards]);
  const [trade, setTrade] = useState("All trades");
  const [tier, setTier] = useState<Tier>("All");
  const allTradesButton = useRef<HTMLButtonElement>(null);

  const visible = cards.filter((c) =>
    (trade === "All trades" || c.trades.includes(trade)) &&
    (tier === "All" || (tier === "Yours" ? c.owned : tier === "Free" ? c.priceLabel === "Free" : c.priceLabel !== "Free")));

  function resetFilters() {
    setTrade("All trades");
    setTier("All");
    allTradesButton.current?.focus();
  }

  return (
    <div className="mt-5">
      {templates.isLoading && <LoadingState label="Loading templates" rows={3} />}
      {templates.error && <ErrorState message={templates.error.message} onRetry={() => templates.refetch()} />}
      {templates.data && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by trade">
              {trades.map((label) => (
                <button
                  key={label}
                  ref={label === "All trades" ? allTradesButton : undefined}
                  type="button"
                  aria-pressed={trade === label}
                  data-on={trade === label}
                  onClick={() => setTrade(label)}
                  className={cn(
                    "tm-chip inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-[13px] font-medium whitespace-nowrap transition-colors",
                    trade === label ? "bg-tm-ink text-white" : "bg-tm-fill-button text-tm-ink hover:bg-tm-hairline",
                    focusRing,
                  )}
                >
                  {label}
                </button>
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
            {visible.map((t) => <TemplateCardView key={t.id} template={t} />)}
          </div>
        </>
      )}
    </div>
  );
}

function TemplateCardView({ template }: { template: TemplateCard }) {
  return (
    <DashCard as="article" tone="outline" className={cn("bg-tm-surface! p-3!", template.current && "border-tm-cta!")}>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h2 className="text-tm-body font-semibold">{template.name}</h2>
        {template.current ? <StatusText>In use</StatusText> : template.owned ? <StatusText>Yours</StatusText> : <Pill tone="outline" className="px-2! py-1!">{template.priceLabel}</Pill>}
      </div>
      {template.description ? <p className="mt-1 text-[13px] text-tm-muted">{template.description}</p> : null}
      {/* Paid price shown with no "inc GST" label: GST inclusivity is not confirmed (ADR-0042 decision 7). */}
      {!template.owned && !template.current && template.priceLabel !== "Free" ? (
        <p className="mt-2 text-[13px] font-medium">{template.priceLabel} one-off</p>
      ) : null}
    </DashCard>
  );
}
