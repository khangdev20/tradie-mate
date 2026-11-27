import Link from "next/link";
import type { ReactNode } from "react";
import { cn, focusRing, onSoft } from "./cn";
import { Icon, type IconName } from "./Icon";

/* ── Facts strip ──────────────────────────────────────────────────────── */

export function FactStrip({ items, className }: { items: Array<{ label: string; icon?: IconName }>; className?: string }) {
  return (
    <ul className={cn("grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-x-8 gap-y-4 border-y border-tm-hairline py-[22px]", className)}>
      {items.map((f) => (
        <li key={f.label} className="flex min-h-7 items-center gap-2.5 text-tm-body font-medium">
          <span className="text-tm-cta">
            <Icon name={f.icon ?? "checkCircle"} size={22} />
          </span>
          {f.label}
        </li>
      ))}
    </ul>
  );
}

/* ── Check list ───────────────────────────────────────────────────────── */

interface CheckListProps {
  items: ReactNode[];
  onDark?: boolean;
  className?: string;
}

/** Ticked feature list (pricing, app section). */
export function CheckList({ items, onDark, className }: CheckListProps) {
  return (
    <ul className={cn("flex flex-col", className)}>
      {items.map((item, i) => (
        <li key={i} className="flex min-h-9 items-center gap-2.5 text-tm-body">
          <span className={onDark ? "text-tm-on-forest-icon" : "text-tm-cta"}>
            <Icon name="check" size={20} strokeWidth={2} />
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/* ── Steps ────────────────────────────────────────────────────────────── */

interface StepItem {
  title: string;
  body: ReactNode;
  /** Small label above, e.g. "BEFORE YOUR FIRST JOB · 5 min" */
  meta?: string;
  media?: ReactNode;
}

/** Big green numbers (How it works). Rendered as an ordered list. */
export function StepGrid({ steps, className }: { steps: StepItem[]; className?: string }) {
  return (
    <ol className={cn("grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-10", className)}>
      {steps.map((s, i) => (
        <li key={s.title} className="flex flex-col">
          {s.media ? <div className="mb-5">{s.media}</div> : null}
          <span aria-hidden className="text-[48px] leading-none font-semibold tracking-[-1.6px] text-tm-cta">
            {i + 1}
          </span>
          {s.meta ? <p className="mt-3 text-tm-caption font-medium uppercase tracking-[0.3px] text-tm-muted">{s.meta}</p> : null}
          <h3 className="mt-3 text-tm-h3">
            <span className="sr-only">Step {i + 1}: </span>
            {s.title}
          </h3>
          <div className="mt-2 text-tm-body text-tm-muted">{s.body}</div>
        </li>
      ))}
    </ol>
  );
}

/** Compact numbered list with 28px circles (customer Welcome). */
export function NumberedList({ items, className }: { items: Array<{ title: string; body?: string }>; className?: string }) {
  return (
    <ol className={cn("flex flex-col", className)}>
      {items.map((it, i) => (
        <li key={it.title} className="flex gap-3.5 border-b border-tm-hairline py-3.5 last:border-b-0">
          <span aria-hidden className={cn("inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-tm-fill-soft text-[14px] font-semibold", onSoft)}>
            {i + 1}
          </span>
          <div>
            <p className="text-tm-body font-medium">{it.title}</p>
            {it.body ? <p className="mt-0.5 text-[14px] leading-5 text-tm-muted">{it.body}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ── Rows ─────────────────────────────────────────────────────────────── */

interface ListRowProps {
  title: ReactNode;
  subtitle?: ReactNode;
  leading?: ReactNode;
  /** Right side: amount, status, button… */
  trailing?: ReactNode;
  href?: string;
  /** 60px (default) or 64px rows */
  size?: "md" | "lg";
  className?: string;
}

/** Flat row with hairline divider. Becomes a link with chevron when `href` is set. */
export function ListRow({ title, subtitle, leading, trailing, href, size = "md", className }: ListRowProps) {
  const inner = (
    <>
      {leading}
      <div className="min-w-0 flex-1">
        <div className="text-tm-body font-medium">{title}</div>
        {subtitle ? <div className="mt-px text-[14px] text-tm-muted">{subtitle}</div> : null}
      </div>
      {trailing}
      {href ? <Icon name="chevronRight" size={20} className="text-tm-muted" /> : null}
    </>
  );
  const base = cn(
    "flex items-center gap-4 border-b border-tm-hairline py-2 last:border-b-0",
    size === "lg" ? "min-h-16" : "min-h-15",
    className,
  );
  if (href) {
    return (
      <li>
        <Link href={href} className={cn(base, "hover:bg-tm-fill/60", focusRing)}>
          {inner}
        </Link>
      </li>
    );
  }
  return <li className={base}>{inner}</li>;
}

/** <ul> wrapper for ListRow with an optional top hairline. */
export function ListGroup({ children, topDivider = true, label, className }: { children: ReactNode; topDivider?: boolean; label?: string; className?: string }) {
  return (
    <ul aria-label={label} className={cn(topDivider && "border-t border-tm-hairline", className)}>
      {children}
    </ul>
  );
}

/* ── Price line with dotted leader ────────────────────────────────────── */

interface PriceLineProps {
  label: ReactNode;
  value: ReactNode;
  /** Struck-out old value shown before the value */
  was?: string;
  className?: string;
}

export function PriceLine({ label, value, was, className }: PriceLineProps) {
  return (
    <div className={cn("flex items-baseline py-[7px] text-tm-small", className)}>
      <span>{label}</span>
      <i aria-hidden className="mx-2 h-px flex-1 -translate-y-[3px] border-b border-dotted border-tm-leader" />
      {was ? (
        <s className="mr-2 text-tm-subtle">
          <span className="sr-only">was </span>
          {was}
        </s>
      ) : null}
      <b className="font-semibold">{value}</b>
    </div>
  );
}

/** Label / value row (Offer schedule, invoice details). */
export function KeyValue({ label, value, strong, className }: { label: ReactNode; value: ReactNode; strong?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 border-b border-tm-hairline py-2.5 text-tm-small last:border-b-0", className)}>
      <dt className={strong ? "font-medium" : "text-tm-muted"}>{label}</dt>
      <dd className={cn("m-0", strong ? "font-semibold" : "font-medium")}>{value}</dd>
    </div>
  );
}

/** <dl> wrapper for KeyValue rows. */
export function KeyValueList({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cn("m-0", className)}>{children}</dl>;
}
