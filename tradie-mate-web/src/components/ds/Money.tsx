import type { ReactNode } from "react";
import { cn } from "./cn";
import { Button, ButtonLink } from "./Button";
import { CheckList } from "./Lists";
import { Eyebrow } from "./Layout";

/* ── Invoice lines ────────────────────────────────────────────────────── */

export function LineItem({ name, detail, amount }: { name: string; detail?: string; amount: string }) {
  return (
    <li className="flex items-center justify-between gap-4 border-b border-tm-hairline py-3 last:border-b-0">
      <div>
        <p className="text-tm-body font-medium">{name}</p>
        {detail ? <p className="text-[14px] text-tm-muted">{detail}</p> : null}
      </div>
      <p className="text-tm-body font-medium tabular-nums">{amount}</p>
    </li>
  );
}

export function LineItems({ children, label = "Invoice items" }: { children: ReactNode; label?: string }) {
  return (
    <ul aria-label={label} className="border-t border-tm-hairline">
      {children}
    </ul>
  );
}

interface AmountSummaryProps {
  lines: Array<{ label: string; value: string }>;
  total: string;
  totalLabel?: string;
  className?: string;
}

/** Subtotal / GST rows then a large total. */
export function AmountSummary({ lines, total, totalLabel = "Total", className }: AmountSummaryProps) {
  return (
    <dl className={cn("m-0", className)}>
      {lines.map((l) => (
        <div key={l.label} className="flex justify-between py-1 text-tm-small text-tm-muted">
          <dt>{l.label}</dt>
          <dd className="m-0 tabular-nums">{l.value}</dd>
        </div>
      ))}
      <div className="mt-2 flex items-baseline justify-between border-t border-tm-hairline pt-3">
        <dt className="text-tm-small text-tm-muted">{totalLabel}</dt>
        <dd className="m-0 text-tm-figure tabular-nums">{total}</dd>
      </div>
    </dl>
  );
}

/** Big headline figure: "8 min", "$286.00", "$43.50". */
export function Figure({ label, value, suffix, note, className }: { label?: string; value: string; suffix?: string; note?: ReactNode; className?: string }) {
  return (
    <div className={className}>
      {label ? <p className="text-[14px] text-tm-muted">{label}</p> : null}
      <p className="mt-0.5 text-tm-figure tabular-nums">
        {value}
        {suffix ? <span className="ml-1 text-[18px] font-medium tracking-normal text-tm-muted">{suffix}</span> : null}
      </p>
      {note ? <p className="mt-0.5 text-[14px] font-medium text-tm-cta">{note}</p> : null}
    </div>
  );
}

/* ── Pricing ──────────────────────────────────────────────────────────── */

interface PricingCardProps {
  /** "PLAN 02" */
  planLabel: string;
  name: string;
  tagline: string;
  features: ReactNode[];
  price: string;
  /** Struck-out regular price, e.g. "$29" */
  was?: string;
  period?: string;
  /** Under the price, e.g. "You save $120 in year one" */
  priceNote?: string;
  ctaLabel: string;
  ctaHref?: string;
  onCtaClick?: () => void;
  /** Corner ribbon, e.g. "FOUNDING PRICE" */
  ribbon?: string;
  /** Forest-green featured plan */
  featured?: boolean;
  className?: string;
}

export function PricingCard({
  planLabel,
  name,
  tagline,
  features,
  price,
  was,
  period = "PER MONTH",
  priceNote,
  ctaLabel,
  ctaHref,
  onCtaClick,
  ribbon,
  featured,
  className,
}: PricingCardProps) {
  const headingId = `plan-${name.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <article
      aria-labelledby={headingId}
      className={cn(
        "relative flex flex-col rounded-tm-feature p-7",
        featured ? "bg-tm-forest text-white" : "border border-tm-hairline bg-tm-canvas",
        className,
      )}
    >
      {ribbon ? (
        <p className={cn("absolute top-0 right-7 -translate-y-1/2 rounded-full px-3 py-1.5 text-[12px] font-semibold tracking-[0.3px]", featured ? "bg-tm-on-forest-icon text-tm-forest" : "bg-tm-cta text-white")}>
          {ribbon}
        </p>
      ) : null}
      <Eyebrow onDark={featured}>{planLabel}</Eyebrow>
      <h3 id={headingId} className="mt-2 text-[28px] font-semibold tracking-[-0.6px]">
        {name}
      </h3>
      <p className={cn("text-tm-body", featured ? "text-tm-on-forest-muted" : "text-tm-muted")}>{tagline}</p>

      <CheckList onDark={featured} items={features} className="mt-6" />

      <div className={cn("mt-auto border-t pt-6", featured ? "border-tm-forest-line" : "border-tm-hairline")}>
        <p className={cn("text-[12px] font-medium tracking-[0.3px]", featured ? "text-tm-on-forest-muted" : "text-tm-muted")}>{period}</p>
        <p className="mt-1 flex items-baseline gap-2">
          {was ? (
            <s className={cn("text-[22px]", featured ? "text-tm-on-forest-muted" : "text-tm-subtle")}>
              <span className="sr-only">Regular price </span>
              {was}
            </s>
          ) : null}
          <span className="text-[48px] leading-none font-semibold tracking-[-1.6px] tabular-nums">
            {was ? <span className="sr-only">Now </span> : null}
            {price}
          </span>
        </p>
        {priceNote ? <p className={cn("mt-2 text-[14px]", featured ? "text-tm-on-forest-muted" : "text-tm-muted")}>{priceNote}</p> : null}
        <div className="mt-5">
          {ctaHref ? (
            <ButtonLink href={ctaHref} variant={featured ? "onForest" : "primary"} size="xl" fullWidth>
              {ctaLabel}
            </ButtonLink>
          ) : (
            <Button onClick={onCtaClick} variant={featured ? "onForest" : "primary"} size="xl" fullWidth>
              {ctaLabel}
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

/* ── Offer schedule bars ──────────────────────────────────────────────── */

interface ScheduleBarsProps {
  /** One bar per month */
  months: Array<{ label: string; amount: number; display: string; discounted?: boolean }>;
  /** Spoken summary */
  label: string;
  height?: number;
}

/** "Your first 6 months" bar chart on the Offer page. */
export function ScheduleBars({ months, label, height = 160 }: ScheduleBarsProps) {
  const max = Math.max(...months.map((m) => m.amount), 1);
  return (
    <figure role="img" aria-label={label} className="m-0">
      <div aria-hidden className="flex items-end gap-3 border-b border-tm-hairline" style={{ height }}>
        {months.map((m) => (
          <div key={m.label} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-2">
            <span className="text-[13px] font-semibold tabular-nums">{m.display}</span>
            <span
              className={cn("w-full rounded-t-[8px]", m.discounted ? "bg-tm-cta" : "bg-tm-hairline-strong")}
              style={{ height: Math.max(6, Math.round((m.amount / max) * (height - 36))) }}
            />
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-2 flex gap-3">
        {months.map((m) => (
          <span key={m.label} className="flex-1 text-center text-[12px] text-tm-subtle">
            {m.label}
          </span>
        ))}
      </div>
    </figure>
  );
}
