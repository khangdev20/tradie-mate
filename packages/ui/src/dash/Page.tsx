// Dashboard page primitives (header, card, eyebrow, dotted-leader row).
import type { ReactNode } from "react";
import { cn } from "../ds/cn";
import { StatusDot, type StatusTone } from "../ds/Status";

interface PageHeaderProps {
  title: string;
  /** Lead paragraph under the title */
  lead?: ReactNode;
  /** Status line: dot + text (e.g. "Live · last published today") */
  status?: { tone: StatusTone; label: ReactNode };
  /** Right-side actions (buttons) */
  actions?: ReactNode;
  leading?: ReactNode;
  belowLead?: ReactNode;
  titleClassName?: string;
  leadClassName?: string;
  className?: string;
}

/** h1 32/600 + optional status/lead, actions on the right. One per page. */
export function PageHeader({ title, lead, status, actions, leading, belowLead, titleClassName, leadClassName, className }: PageHeaderProps) {
  return (
    <div className={cn("tm-page-header mb-6 flex flex-wrap items-start justify-between gap-6 border-b border-tm-hairline pb-5", className)}>
      <div className={cn("min-w-0", leading ? "flex items-center gap-2.5" : undefined)}>
        {leading}
        <div className="min-w-0">
          <h1 className={cn("tm-page-title text-[32px] font-semibold leading-tight tracking-[-0.8px]", titleClassName)}>{title}</h1>
          {status ? (
            <p className="tm-page-status mt-1.5 inline-flex items-center gap-2 text-tm-small">
              <StatusDot tone={status.tone} className="size-2" />
              {status.label}
            </p>
          ) : null}
          {lead ? <p className={cn("tm-page-lead mt-1.5 max-w-[640px] text-tm-small text-tm-muted", leadClassName)}>{lead}</p> : null}
          {belowLead}
        </div>
      </div>
      {actions ? <div className="tm-page-actions flex max-w-full flex-wrap gap-3">{actions}</div> : null}
    </div>
  );
}

interface DashCardProps {
  children: ReactNode;
  /** Background fill (default), surface, or hairline outline. */
  tone?: "fill" | "surface" | "outline";
  as?: "div" | "section" | "article";
  className?: string;
}

/** Flat dashboard card with the shared card radius and padding. */
export function DashCard({ children, tone = "surface", as: Tag = "div", className }: DashCardProps) {
  const toneClass =
    tone === "fill"
      ? "border border-tm-hairline bg-tm-fill"
      : tone === "outline"
        ? "border border-tm-hairline-strong bg-tm-surface"
        : "border border-tm-hairline bg-tm-surface";
  return <Tag data-tone={tone} className={cn("tm-card box-border rounded-tm-card p-6", toneClass, className)}>{children}</Tag>;
}

/** Small uppercase green kicker ("THIS MONTH"). */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("tm-cap text-[12px] font-semibold tracking-[1px] text-tm-cta", className)}>{children}</p>;
}

interface LeaderRowProps {
  label: ReactNode;
  value: ReactNode;
  /** bigger total row */
  strong?: boolean;
  className?: string;
}

/** label … value with a dotted leader between. */
export function LeaderRow({ label, value, strong, className }: LeaderRowProps) {
  return (
    <div
      className={cn(
        "tm-lr flex items-baseline",
        strong ? "tm-lr-strong pt-2.5 text-[20px] font-semibold tracking-[-0.3px]" : "py-1.5 text-tm-small",
        className,
      )}
    >
      <span>{label}</span>
      <i aria-hidden className="mx-2 h-px flex-1 -translate-y-[3px] border-b border-dotted border-tm-leader" />
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

/** Zig-zag "torn paper" top/bottom edge wrapper (receipt-style panels). */
export function TornPanel({ children, className }: { children: ReactNode; className?: string }) {
  // top edge: teeth point up into the panel; bottom edge: teeth point down.
  const topEdge =
    "0,0 21.1,10 42.1,0 63.2,10 84.2,0 105.3,10 126.3,0 147.4,10 168.4,0 189.5,10 210.5,0 231.6,10 252.6,0 273.7,10 294.7,0 315.8,10 336.8,0 357.9,10 378.9,0 400,10 400,10 0,10";
  const bottomEdge =
    "0,10 21.1,0 42.1,10 63.2,0 84.2,10 105.3,0 126.3,10 147.4,0 168.4,10 189.5,0 210.5,10 231.6,0 252.6,10 273.7,0 294.7,10 315.8,0 336.8,10 357.9,0 378.9,10 400,0 400,0 0,0";
  return (
    <div className={className}>
      <svg viewBox="0 0 400 10" preserveAspectRatio="none" aria-hidden className="block h-2.5 w-full">
        <polygon points={topEdge} className="fill-tm-surface" />
      </svg>
      <div className="bg-tm-surface px-6 py-5">{children}</div>
      <svg viewBox="0 0 400 10" preserveAspectRatio="none" aria-hidden className="block h-2.5 w-full">
        <polygon points={bottomEdge} className="fill-tm-surface" />
      </svg>
    </div>
  );
}
