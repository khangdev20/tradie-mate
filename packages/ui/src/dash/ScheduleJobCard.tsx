"use client";

import type { DragEvent, ReactNode } from "react";
import { cn, focusRing } from "../ds/cn";
import { StatusText, type StatusTone } from "../ds/Status";

export type ScheduleJobCardStatus = "Confirmed" | "Waiting for the customer" | "Not assigned" | "On site";

const TONE: Record<ScheduleJobCardStatus, StatusTone> = {
  Confirmed: "positive",
  "Waiting for the customer": "warning",
  "Not assigned": "neutral",
  "On site": "positive",
};

export interface ScheduleJobCardProps {
  assignee: string;
  time?: string;
  work: string;
  customer: string;
  suburb: string;
  status: ScheduleJobCardStatus;
  phone?: string;
  notes?: string;
  /** compact = week column; expanded = day view */
  density?: "compact" | "expanded";
  draggable?: boolean;
  dragPayload?: string;
  onDragStart?: (payload: string) => void;
  onDragEnd?: () => void;
  selected?: boolean;
  onSelect?: () => void;
  className?: string;
  trailing?: ReactNode;
}

function labelOf(props: ScheduleJobCardProps) {
  const when = props.time ? `${props.time}, ` : "";
  return `${props.work} for ${props.customer} in ${props.suburb}, ${when}assigned to ${props.assignee}, ${props.status}`;
}

/** Rich schedule job card — assignee + customer/visit fields (ADR first-party calendar). */
export function ScheduleJobCard({
  assignee,
  time,
  work,
  customer,
  suburb,
  status,
  phone,
  notes,
  density = "compact",
  draggable = false,
  dragPayload,
  onDragStart,
  onDragEnd,
  selected = false,
  onSelect,
  className,
  trailing,
}: ScheduleJobCardProps) {
  const expanded = density === "expanded";
  const waiting = status === "Waiting for the customer" || status === "Not assigned";

  function handleDragStart(event: DragEvent<HTMLElement>) {
    if (!draggable || !dragPayload) return;
    event.dataTransfer.setData("text/plain", dragPayload);
    event.dataTransfer.effectAllowed = "move";
    onDragStart?.(dragPayload);
  }

  return (
    <article
      draggable={draggable}
      onDragStart={handleDragStart}
      onDragEnd={onDragEnd}
      aria-label={labelOf({ assignee, time, work, customer, suburb, status })}
      aria-pressed={onSelect ? selected : undefined}
      tabIndex={onSelect || draggable ? 0 : undefined}
      onClick={onSelect}
      onKeyDown={
        onSelect
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect();
              }
            }
          : undefined
      }
      className={cn(
        "rounded-[10px] border border-l-[3px] text-left leading-snug outline-none",
        waiting
          ? "border-tm-hairline border-l-tm-warn-dot bg-tm-warn-tint text-tm-warn-text"
          : "border-tm-hairline border-l-tm-cta bg-tm-cta-tint text-tm-cta-tint-text",
        selected && "ring-2 ring-tm-cta ring-offset-1",
        draggable && "cursor-grab active:cursor-grabbing",
        expanded ? "p-3" : "px-2.5 py-2",
        focusRing,
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className={cn("font-semibold", expanded ? "text-[14px]" : "text-[12px]")}>
          {time ? <span className="tabular-nums">{time} · </span> : null}
          {work}
        </p>
        {trailing}
      </div>
      <p className={cn("mt-0.5", expanded ? "text-[13px]" : "text-[11px]")}>
        <span className="font-medium text-tm-ink">{customer}</span>
        <span className="text-tm-muted"> · {suburb}</span>
      </p>
      <p className={cn("mt-1 text-tm-ink", expanded ? "text-[13px]" : "text-[11px]")}>
        <span className="text-tm-muted">Assigned · </span>
        {assignee}
      </p>
      {expanded && phone ? <p className="mt-1 text-[13px] text-tm-muted">{phone}</p> : null}
      {expanded && notes ? <p className="mt-1 text-[13px] text-tm-muted">{notes}</p> : null}
      <StatusText tone={TONE[status]} className={cn("mt-1", expanded ? "text-[12px]!" : "text-[11px]!")}>
        {status}
      </StatusText>
    </article>
  );
}
