// OS-style list groups (design/SiteDashboard .grp / .gh / .row / .tg / .stat).
// ADR-0033. Used on the compact control-panel screens only.
import type { ReactNode } from "react";
import { cn, focusRing } from "../ds/cn";

export function Group({ children, className, as: Tag = "section", id, "aria-label": ariaLabel, "aria-labelledby": ariaLabelledBy }: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "article";
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  return (
    <Tag id={id} aria-label={ariaLabel} aria-labelledby={ariaLabelledBy} className={cn("tm-grp overflow-hidden rounded-tm-os-card border border-tm-os-line bg-tm-surface", className)}>
      {children}
    </Tag>
  );
}

export function GroupHeader({ children, actions, className }: { children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn("tm-gh flex h-10 items-center justify-between gap-2 border-b border-tm-os-row-line px-3.5 text-[13px] font-semibold", className)}>
      <span className="min-w-0 truncate">{children}</span>
      {actions ? <span className="flex shrink-0 items-center gap-2">{actions}</span> : null}
    </div>
  );
}

type GroupRowProps = {
  children: ReactNode;
  className?: string;
  /** renders a hoverable, focusable row button */
  onSelect?: () => void;
  selected?: boolean;
  href?: string;
};

export function GroupRow({ children, className, onSelect, selected, href }: GroupRowProps) {
  const base = cn(
    "tm-row flex min-h-10 w-full items-center gap-3 border-b border-tm-os-row-line px-3.5 text-[13px] last:border-b-0",
    "pointer-coarse:min-h-11 max-md:min-h-11",
    selected && "bg-tm-os-row-on",
    className,
  );
  if (href) {
    return <a href={href} className={cn(base, "hover:bg-tm-os-row-hover", focusRing)}>{children}</a>;
  }
  if (onSelect) {
    return (
      <button type="button" onClick={onSelect} aria-pressed={!!selected} className={cn(base, "text-left hover:bg-tm-os-row-hover", focusRing)}>
        {children}
      </button>
    );
  }
  return <div className={base}>{children}</div>;
}

export type TagTone = "positive" | "warning" | "danger" | "neutral";

const TAG_TONE: Record<TagTone, string> = {
  positive: "bg-tm-os-tag-green-bg text-tm-forest",
  warning: "bg-tm-os-tag-amber-bg text-tm-os-tag-amber-text",
  danger: "bg-tm-danger-tint text-tm-danger-text",
  neutral: "bg-tm-os-row-line text-tm-os-tag-neutral-text",
};
const TAG_DOT: Record<TagTone, string> = {
  positive: "bg-tm-cta",
  warning: "bg-tm-os-tag-amber-dot",
  danger: "bg-tm-os-tag-red-dot",
  neutral: "bg-tm-os-tag-neutral-dot",
};

/** 20px tinted pill with a 6px dot + text (.tg). Never colour alone. */
export function Tag({ tone = "neutral", children, className, dot = true }: { tone?: TagTone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("tm-tag inline-flex h-5 shrink-0 items-center gap-[5px] whitespace-nowrap rounded-[10px] px-2 text-[12px] font-medium", TAG_TONE[tone], className)}>
      {dot ? <i aria-hidden className={cn("size-1.5 rounded-full", TAG_DOT[tone])} /> : null}
      {children}
    </span>
  );
}

export interface StatBandItem {
  label: string;
  value: string;
  sub?: ReactNode;
}

/** Four figures between hairlines (.stat band). */
export function StatBand({ items, className }: { items: StatBandItem[]; className?: string }) {
  return (
    <dl className={cn("tm-statband flex overflow-hidden rounded-tm-os-card border border-tm-os-line bg-tm-surface", className)}>
      {items.map(({ label, value, sub }, i) => (
        <div key={label} className={cn("tm-stat min-w-0 flex-1 px-4 py-3.5", i > 0 && "border-l border-tm-os-row-line")}>
          <dt className="text-[12px] text-tm-os-muted">{label}</dt>
          <dd className="mt-0.5 text-[22px] font-semibold leading-7 tracking-[-0.4px] tabular-nums">{value}</dd>
          {sub ? <dd className="mt-0.5 text-[12px] text-tm-os-muted">{sub}</dd> : null}
        </div>
      ))}
    </dl>
  );
}