import type { ReactNode } from "react";
import { cn, onSoft } from "./cn";
import { Icon, type IconName } from "./Icon";

export type StatusTone = "positive" | "warning" | "danger" | "neutral";

const DOT: Record<StatusTone, string> = {
  positive: "bg-tm-cta",
  warning: "bg-tm-warn-dot",
  danger: "bg-tm-danger-dot",
  neutral: "bg-tm-neutral-dot",
};
const TEXT: Record<StatusTone, string> = {
  positive: "text-tm-cta",
  warning: "text-tm-warn-text",
  danger: "text-tm-danger-text",
  neutral: "text-tm-muted",
};

export function StatusDot({ tone = "positive", className }: { tone?: StatusTone; className?: string }) {
  return <span aria-hidden className={cn("tm-dot inline-block size-[7px] shrink-0 rounded-full", DOT[tone], className)} />;
}

interface StatusTextProps {
  children: ReactNode;
  tone?: StatusTone;
  /** strong = coloured 14px/500, quiet = muted text with coloured dot */
  emphasis?: "strong" | "quiet";
  className?: string;
}

/** 7px dot + words. The design never uses filled badges. */
export function StatusText({ children, tone = "positive", emphasis = "strong", className }: StatusTextProps) {
  return (
    <span data-tone={tone} className={cn("tm-statustext inline-flex items-center gap-1.5 text-[14px]", emphasis === "strong" ? cn("font-medium", TEXT[tone]) : "text-tm-muted", className)}>
      <StatusDot tone={tone} />
      {children}
    </span>
  );
}

interface PillProps {
  children: ReactNode;
  /** solid = green (ALL PAID), outline = map pin, ink = selected pin, soft = neutral label */
  tone?: "solid" | "outline" | "ink" | "soft";
  icon?: IconName;
  className?: string;
}

/** Small non-interactive label. */
export function Pill({ children, tone = "solid", icon, className }: PillProps) {
  return (
    <span
      data-tone={tone}
      className={cn(
        "tm-pill inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[13px] leading-none font-medium whitespace-nowrap",
        tone === "solid" && "bg-tm-cta text-white",
        tone === "outline" && "border border-tm-hairline-strong bg-tm-surface font-semibold text-tm-ink",
        tone === "ink" && "bg-tm-ink font-semibold text-white",
        tone === "soft" && cn("bg-tm-fill-soft text-tm-ink", onSoft),
        className,
      )}
    >
      {icon ? <Icon name={icon} size={14} strokeWidth={2} /> : null}
      {children}
    </span>
  );
}

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

interface AvatarProps {
  name: string;
  /** 28/32 (OS rows), 44 (OS detail), 48 (results), 56 (profile header), 96 (large profile) */
  size?: 28 | 32 | 40 | 44 | 48 | 56 | 96;
  tone?: "ink" | "soft";
  className?: string;
}

/** Initials avatar. Decorative: the name is always printed next to it. */
export function Avatar({ name, size = 48, tone = "ink", className }: AvatarProps) {
  const font = size >= 96 ? "text-[32px] tracking-[-0.6px]" : size >= 56 ? "text-[18px]" : size >= 48 ? "text-[16px]" : size >= 44 ? "text-[15px]" : size >= 40 ? "text-[14px]" : size >= 32 ? "text-[12px]" : "text-[11px]";
  return (
    <span
      aria-hidden
      data-size={size}
      className={cn(
        "tm-avatar inline-flex shrink-0 items-center justify-center rounded-full font-semibold",
        tone === "ink" ? "bg-tm-ink text-white" : "bg-tm-fill-soft text-tm-ink",
        font,
        className,
      )}
      style={{ width: size, height: size }}
    >
      {initialsOf(name)}
    </span>
  );
}

interface RatingProps {
  value: number;
  count?: number;
  /** Show five stars (true) or one star + number (false, default) */
  stars?: boolean;
  className?: string;
}

export function Rating({ value, count, stars = false, className }: RatingProps) {
  const label = `${value.toFixed(1)} out of 5${count != null ? `, ${count} reviews` : ""}`;
  return (
    <span role="img" aria-label={label} className={cn("inline-flex items-center gap-1.5 text-[14px] font-medium", className)}>
      {stars ? (
        <span className="inline-flex text-tm-ink" aria-hidden>
          {[0, 1, 2, 3, 4].map((i) => (
            <Icon key={i} name="star" size={16} className={i < Math.round(value) ? "fill-current" : "text-tm-hairline-strong"} />
          ))}
        </span>
      ) : (
        <Icon name="star" size={16} className="fill-current" />
      )}
      <span aria-hidden>{value.toFixed(1)}</span>
      {count != null ? <span aria-hidden className="font-normal text-tm-muted">· {count} reviews</span> : null}
    </span>
  );
}

/** "✓ Documents checked 12 Nov" */
export function VerifiedLine({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[14px] font-medium text-tm-cta", className)}>
      <Icon name="checkCircle" size={18} />
      {children}
    </span>
  );
}

export interface StatItem {
  label: string;
  value: string;
}

/** 2–4 figures between hairlines (Profile: Jobs / Reply / Since). */
export function StatStrip({ items, className }: { items: StatItem[]; className?: string }) {
  return (
    <dl className={cn("m-0 flex border-y border-tm-hairline py-4", className)}>
      {items.map((s, i) => (
        <div key={s.label} className={cn("flex-1", i > 0 && "border-l border-tm-hairline pl-4")}>
          <dt className="text-[14px] text-tm-muted">{s.label}</dt>
          <dd className="m-0 mt-0.5 text-[22px] font-semibold tracking-[-0.4px] tabular-nums">{s.value}</dd>
        </div>
      ))}
    </dl>
  );
}

interface NoticeProps {
  children: ReactNode;
  title?: string;
  /** neutral = fill box (legal note), positive/warning/danger = tinted */
  tone?: "neutral" | "positive" | "warning" | "danger";
  icon?: IconName;
  className?: string;
}

/** Inline information box. Danger notices are announced (role="alert"). */
export function Notice({ children, title, tone = "neutral", icon, className }: NoticeProps) {
  const toneClass = {
    neutral: cn("bg-tm-fill text-tm-muted", onSoft),
    positive: "bg-tm-cta-tint text-tm-cta-tint-text",
    warning: "bg-tm-warn-tint text-tm-warn-text",
    danger: "bg-tm-danger-tint text-tm-danger-text",
  }[tone];
  return (
    <div role={tone === "danger" ? "alert" : undefined} className={cn("tm-notice flex gap-3 rounded-tm-card px-[18px] py-4 text-[14px] leading-5", toneClass, className)}>
      {icon ? <Icon name={icon} size={20} className="mt-px shrink-0" /> : null}
      <div>
        {title ? <p className={cn("text-tm-body font-semibold", tone === "neutral" && "text-tm-ink")}>{title}</p> : null}
        <div className={title ? "mt-0.5" : undefined}>{children}</div>
      </div>
    </div>
  );
}
