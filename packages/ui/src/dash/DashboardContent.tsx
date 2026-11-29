import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button, type ButtonProps } from "../ds/Button";
import { cn, focusRing } from "../ds/cn";
import { Icon, type IconName } from "../ds/Icon";
import { DashCard } from "./Page";
import { DataRow, DataTable, type Column } from "./DataTable";

export function CardHeading({ children, lead, className }: { children: ReactNode; lead?: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <h2 className="text-[17px] font-semibold tracking-tight">{children}</h2>
      {lead ? <p className="mt-1 text-[13px] text-tm-muted">{lead}</p> : null}
    </div>
  );
}

export function MetricCards({ items }: { items: { label: string; value: string; note: ReactNode }[] }) {
  return (
    <dl className={cn("grid gap-3.5 sm:grid-cols-2", items.length === 3 ? "xl:grid-cols-3" : "xl:grid-cols-4")}>
      {items.map(({ label, value, note }) => (
        <DashCard key={label} className="p-5">
          <dt className="text-[13px] text-tm-muted">{label}</dt>
          <dd className="mt-1.5 text-[26px] font-semibold leading-tight tracking-tight tabular-nums">{value}</dd>
          <dd className="mt-1.5 text-[13px] text-tm-muted">{note}</dd>
        </DashCard>
      ))}
    </dl>
  );
}

export function DashboardTable({ label, columns, rows }: { label: string; columns: Column[]; rows: ReactNode[][] }) {
  return (
    <TableScroll label={label}>
      <DataTable label={label} columns={columns}>
        {rows.map((cells, index) => <DataRow key={index} cells={cells} columns={columns} />)}
      </DataTable>
    </TableScroll>
  );
}

export function TableScroll({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className={cn("overflow-x-auto rounded-sm", focusRing)}>
      {children}
    </div>
  );
}

export function DashboardNote({ children, icon = "info", tone = "neutral" }: {
  children: ReactNode;
  icon?: IconName;
  tone?: "neutral" | "positive" | "warning";
}) {
  return (
    <div className={cn(
      "flex items-start gap-3 rounded-tm-control px-4 py-3.5 text-tm-small",
      tone === "warning" && "bg-tm-warn-tint text-tm-warn-text",
      tone === "positive" && "bg-tm-cta-tint text-tm-cta-tint-text",
      tone === "neutral" && "border border-tm-hairline bg-tm-surface",
    )}>
      <Icon name={icon} size={18} className="mt-0.5 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className={cn("inline-flex min-h-11 items-center font-medium text-tm-cta underline-offset-4 hover:underline", focusRing)}>{children}</Link>;
}

export function Photo({ name, alt, className, sizes = "(min-width: 1280px) 400px, 80vw" }: {
  name: "van" | "drain" | "sink" | "bathroom";
  alt: string;
  className?: string;
  sizes?: string;
}) {
  return (
    <div className={cn("relative overflow-hidden bg-tm-fill-button", className)}>
      <Image src={`/dashboard/${name}.jpg`} alt={alt} fill sizes={sizes} className="object-cover" />
    </div>
  );
}

export function Meter({ value, max = 100 }: { value: number; max?: number }) {
  return (
    <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-tm-track">
      <span className="block h-full rounded-full bg-tm-cta" style={{ width: `${100 * value / max}%` }} />
    </span>
  );
}

/** An artboard action whose write, send, or export flow is outside the prototype. */
export function SampleAction({ children, className, ...props }: ButtonProps) {
  return (
    <Button {...props} aria-disabled className={cn("aria-disabled:opacity-100 aria-disabled:cursor-default", className)}>
      {children}
    </Button>
  );
}

type StackedBarPart = { label: string; share: number } & (
  { tone: "neutral" | "warm" | "green" } | { colorClassName: string }
);

export function StackedBar({ parts, barClassName }: { parts: StackedBarPart[]; barClassName?: string }) {
  const colors = { neutral: "bg-tm-hairline-strong", warm: "bg-tm-warn-dot", green: "bg-tm-forest" };
  const segments = parts.map((part) => ({
    ...part,
    color: "colorClassName" in part ? part.colorClassName : colors[part.tone],
  }));
  return (
    <>
      <div aria-hidden className={cn("flex h-3.5 overflow-hidden rounded-full bg-tm-track", barClassName)}>
        {segments.map(({ label, share, color }) => <span key={label} className={color} style={{ width: `${share}%` }} />)}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-tm-muted">
        {segments.map(({ label, color }) => (
          <li key={label} className="flex items-center gap-1.5"><span aria-hidden className={cn("size-2 rounded-sm", color)} />{label}</li>
        ))}
      </ul>
    </>
  );
}

export function CashFlowChart({ weeks }: { weeks: { label: string; incoming: number; outgoing: number }[] }) {
  const max = Math.max(...weeks.map((week) => Math.max(week.incoming, week.outgoing)));
  const currency = (value: number) => `$${value.toLocaleString("en-AU")}`;
  return (
    <ul aria-label="Expected cash flow by week" className="mt-4 grid grid-cols-4 gap-2">
      {weeks.map(({ label, incoming, outgoing }) => (
        <li key={label} className="text-center text-[12px] text-tm-muted">
          <div className="flex h-24 items-end justify-center gap-1.5" aria-hidden>
            <span className="w-4 rounded-t-sm bg-tm-cta" style={{ height: `${incoming / max * 100}%` }} />
            <span className="w-4 rounded-t-sm bg-tm-warn-dot" style={{ height: `${outgoing / max * 100}%` }} />
          </div>
          <span className="mt-1 block">{label}</span><span className="sr-only">, coming in {currency(incoming)}, going out {currency(outgoing)}</span>
        </li>
      ))}
    </ul>
  );
}
