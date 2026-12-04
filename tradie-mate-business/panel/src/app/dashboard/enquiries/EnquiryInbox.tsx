"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Avatar,
  Button,
  ButtonLink,
  DashCard,
  Eyebrow,
  Icon,
  SampleAction,
  StatusDot,
  cn,
  focusRing,
  type StatusTone,
} from "@tradiemate/ui";
import { useAcceptEnquiry, useEnquiries, useEnquiry } from "../../../lib/queries/website";
import { toEnquiryRow, type EnquiryRow } from "../../../lib/adapters/website";
import { EmptyState, ErrorState, LoadingState } from "../../../components/states";
import { ConfirmDialog } from "../../../components/confirm";
import { LoadMore } from "../../../components/load-more";
import { formatDateTime } from "../../../lib/format";

// UI label -> API status value. "All" sends no status filter.
const FILTERS: { label: string; status?: string }[] = [
  { label: "All" },
  { label: "New", status: "new" },
  { label: "Replied", status: "replied" },
  { label: "Quoted", status: "quoted" },
  { label: "Booked", status: "booked" },
];
const TONE: Record<EnquiryRow["statusTone"], StatusTone> = {
  positive: "positive", neutral: "neutral", warning: "warning", danger: "danger",
};

/** Chip without a count — enquiry status totals are not returned by the API (ADR-0045). */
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

export function EnquiryInbox() {
  const [filter, setFilter] = useState("All");
  const status = FILTERS.find((f) => f.label === filter)?.status;
  const enquiries = useEnquiries(status);
  const rows = enquiries.items.map(toEnquiryRow);
  const [selection, setSelection] = useState<string | null>(null);
  const selected = rows.find((r) => r.id === selection) ?? rows[0];
  const detail = useEnquiry(selected?.id);
  const accept = useAcceptEnquiry();
  const [intent, setIntent] = useState<{ id: string; name: string; key: string } | null>(null);
  const [booked, setBooked] = useState<{ enquiryId: string; jobId: string } | null>(null);
  const confirmationLink = useRef<HTMLAnchorElement>(null);
  const closeConfirmation = useCallback(() => setIntent(null), []);
  const acceptedJobId = booked?.enquiryId === selected?.id ? booked?.jobId : detail.data?.jobId;

  useEffect(() => {
    if (booked) confirmationLink.current?.focus();
  }, [booked]);

  return (
    <>
      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Enquiry status">
        {FILTERS.map(({ label }) => (
          <FilterChip key={label} selected={filter === label} onSelect={() => setFilter(label)}>{label}</FilterChip>
        ))}
      </div>
      <div role="status" aria-live="polite">
        {booked && (
          <p className="mt-4 text-tm-cta">
            Enquiry booked.{" "}
            <a ref={confirmationLink} className={cn("inline-flex min-h-11 items-center underline", focusRing)}
              href={`/dashboard/schedule#job-${booked.jobId}`}>View booked job</a>
          </p>
        )}
      </div>
      {enquiries.isLoading && <LoadingState label="Loading enquiries" />}
      {enquiries.error && <ErrorState message={enquiries.error.message} onRetry={() => enquiries.refetch()} />}
      <div className="mt-5 grid items-start gap-8 xl:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
        <div className="min-w-0">
          {!enquiries.isLoading && !rows.length ? (
            <EmptyState
              title="Nothing here"
              message="New requests from your site show up in this list."
            />
          ) : (
            <ul aria-label="Enquiries">
              {rows.map((item) => (
                <li key={item.id} className="border-b border-tm-hairline">
                  <button type="button" aria-pressed={item.id === selected?.id} onClick={() => setSelection(item.id)}
                    className={cn("flex w-full gap-3 rounded-tm-control px-4 py-3 text-left hover:bg-tm-fill", item.id === selected?.id && "bg-tm-fill", focusRing)}>
                    <Avatar name={item.name} tone="soft" size={28} />
                    <span className="grid min-w-0 flex-1 gap-1">
                      <span className="flex flex-wrap justify-between gap-x-2 text-[13px]">
                        {/* Suburb stays removed (no API). Name alone, no empty suburb slot. */}
                        <span className={cn(item.status === "new" ? "font-semibold" : "font-medium")}>{item.name}</span>
                        <span className="whitespace-nowrap text-tm-muted">{item.received}</span>
                      </span>
                      {item.preview ? <span className="truncate text-[13px] text-tm-muted">{item.preview}</span> : null}
                      <span className="flex items-center gap-1.5 text-[13px]">
                        <StatusDot tone={TONE[item.statusTone]} />
                        {item.statusLabel} · {item.kindLabel}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {enquiries.data ? (
            <LoadMore loaded={rows.length} noun="enquiries" singular="enquiry" hasMore={!!enquiries.hasNextPage}
              loading={enquiries.isFetchingNextPage} onLoadMore={() => { void enquiries.fetchNextPage(); }} />
          ) : null}
        </div>
        {selected ? (
          <div className="min-w-0">
            <DashCard>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-[16px]! font-semibold tracking-tight">{selected.name}</h2>
                  {selected.phone ? <p className="mt-0.5 text-tm-small text-tm-muted">{selected.phone}</p> : null}
                </div>
                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium">
                  <StatusDot tone={TONE[selected.statusTone]} />
                  {selected.statusLabel}
                </span>
              </div>
              <div className="mt-[18px] border-t border-dashed border-tm-hairline-strong pt-4">
                <Eyebrow className="uppercase">{selected.kindLabel} · {detail.data ? formatDateTime(detail.data.createdAt) : ""}</Eyebrow>
                {detail.isLoading ? <LoadingState label="Loading enquiry" rows={2} /> : null}
                {detail.error ? <ErrorState message={detail.error.message} onRetry={() => detail.refetch()} /> : null}
                {detail.data ? (
                  <p className="mt-2 max-w-prose text-[14px]! leading-5!">{detail.data.message}</p>
                ) : selected.preview ? (
                  <p className="mt-2 max-w-prose text-[14px]! leading-5! text-tm-muted">{selected.preview}</p>
                ) : null}
                {selected.photoCount > 0 ? (
                  <div className="mt-4 flex gap-2.5">
                    <span className="sr-only">{selected.photoCount} attached photos</span>
                    {Array.from({ length: selected.photoCount }).map((_, index) => (
                      <span key={index} aria-hidden className="h-[84px] w-[112px] rounded-[10px] bg-tm-os-photo" />
                    ))}
                  </div>
                ) : null}
              </div>
              {selected.status === "booked" || acceptedJobId ? (
                <p className="mt-5 flex items-center gap-2 text-[13px] font-medium text-tm-cta">
                  <Icon name="check" size={16} />
                  In your Jobs. {selected.name.split(" ")[0]} is in your Customers.
                </p>
              ) : (
                <div className="mt-[22px] flex flex-wrap gap-2.5">
                  <Button size="sm" className="min-h-12!" onClick={() => {
                    accept.reset();
                    setIntent({ id: selected.id, name: selected.name, key: crypto.randomUUID() });
                  }}>Add to my jobs</Button>
                  <ButtonLink href="/dashboard/quotes" size="sm" variant="secondary">Send a quote</ButtonLink>
                  <SampleAction size="sm" variant="secondary">{selected.status === "replied" ? "Replied" : "Reply by text"}</SampleAction>
                </div>
              )}
            </DashCard>
            <p className="mt-3.5 px-1 text-[13px] leading-[19px] text-tm-muted">
              Not for you? Leave it. Requests with no reply for 3 days are marked closed, and the customer is told.
            </p>
          </div>
        ) : null}
      </div>
      <ConfirmDialog
        open={!!intent}
        title="Add this enquiry to your jobs?"
        confirmLabel="Add job"
        pending={accept.isPending}
        onCancel={closeConfirmation}
        onConfirm={() => {
          if (!intent) return;
          accept.mutate(intent, {
            onSuccess: ({ jobId }) => {
              setBooked({ enquiryId: intent.id, jobId });
              closeConfirmation();
            },
          });
        }}
      >
        Create a job for {intent?.name} and mark the enquiry as booked.
        {accept.error && <p role="alert" className="mt-3 text-tm-danger">{accept.error.message}</p>}
      </ConfirmDialog>
    </>
  );
}
