import type { ReactNode } from "react";
import { Button, cn, onSoft, Icon, StatusText, type StatusTone } from "@tradiemate/ui";

interface ProgressStepsProps {
  steps: string[];
  /** 0-based index of the current step */
  current: number;
  className?: string;
}

/** 4px segmented progress with "Step 2 of 4 · Your business" (Join). */
export function ProgressSteps({ steps, current, className }: ProgressStepsProps) {
  return (
    <nav aria-label="Sign-up progress" className={className}>
      <p className="text-[14px] text-tm-muted">
        Step {current + 1} of {steps.length} · <span className="font-medium text-tm-ink">{steps[current]}</span>
      </p>
      <ol className="mt-3 flex gap-2">
        {steps.map((s, i) => (
          <li key={s} aria-current={i === current ? "step" : undefined} className="flex-1">
            <span className="sr-only">
              {s}
              {i < current ? ", done" : i === current ? ", current step" : ", not started"}
            </span>
            <span aria-hidden className={cn("block h-1 rounded-[2px]", i <= current ? "bg-tm-cta" : "bg-tm-hairline")} />
          </li>
        ))}
      </ol>
    </nav>
  );
}

interface UploadRowProps {
  title: string;
  hint?: string;
  /** Status text. Without `onUpload` it replaces the button; with it, both show (e.g. "Upload failed" + Try again). */
  status?: { label: string; tone: StatusTone };
  /** Accessible name for the button, e.g. "Upload trade licence" */
  actionLabel?: string;
  /** Visible button text (default "Upload") */
  actionText?: string;
  /** Chosen file name, shown under the hint */
  fileName?: string;
  disabled?: boolean;
  onUpload?: () => void;
}

/** Document line in sign-up: name, hint, Upload button or status (Join step 3). */
export function UploadRow({ title, hint, status, actionLabel, actionText = "Upload", fileName, disabled, onUpload }: UploadRowProps) {
  const showButton = !status || onUpload;
  return (
    <li className="flex min-h-[72px] flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-tm-hairline py-3 last:border-b-0">
      <div className="min-w-0">
        <p className="text-tm-body font-medium">{title}</p>
        {hint ? <p className="text-[14px] text-tm-muted">{hint}</p> : null}
        {fileName ? <p className="text-[14px] break-all text-tm-muted">{fileName}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {status ? <StatusText tone={status.tone}>{status.label}</StatusText> : null}
        {showButton ? (
          // aria-disabled (not disabled) so the button keeps focus while an upload runs.
          <Button
            variant="secondary"
            size="sm"
            icon="upload"
            aria-disabled={disabled || undefined}
            onClick={disabled ? undefined : onUpload}
            aria-label={actionLabel ?? `Upload ${title}`}
          >
            {actionText}
          </Button>
        ) : null}
      </div>
    </li>
  );
}

/* ── Find a tradie ────────────────────────────────────────────────────── */

interface TradieResultProps {
  name: string;
  /** "Plumber · Paddington" */
  trade: string;
  rate: string;
  /** "3 km · about 8 min away" */
  distance?: string;
  /** "Documents checked 12 Nov · replies within 1 hr" */
  trust?: string;
  /** Highlighted (matches the selected map pin) */
  selected?: boolean;
  /** Action slot: View profile / Book buttons */
  actions?: ReactNode;
  avatar: ReactNode;
}

/** Search result row; selected rows get a fill and a 3px green inset bar. */
export function TradieResult({ name, trade, rate, distance, trust, selected, actions, avatar }: TradieResultProps) {
  return (
    <li
      aria-current={selected ? "true" : undefined}
      className={cn("flex gap-3.5 border-b border-tm-hairline px-5 py-4", selected && "bg-tm-fill shadow-[inset_3px_0_0_var(--tm-cta)]")}
    >
      {avatar}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-tm-body font-semibold">{name}</h3>
          <p className="text-tm-small font-semibold tabular-nums">{rate}</p>
        </div>
        <p className="text-[14px] text-tm-muted">{trade}</p>
        {distance ? (
          <p className="mt-1 inline-flex items-center gap-1.5 text-[14px] font-semibold">
            <Icon name="navigate" size={14} strokeWidth={2} className="text-tm-cta" />
            {distance}
          </p>
        ) : null}
        {trust ? (
          <p className="mt-1 flex items-center gap-1.5 text-[14px] text-tm-muted">
            <Icon name="checkCircle" size={16} className="text-tm-cta" />
            {trust}
          </p>
        ) : null}
        {actions ? <div className="mt-3 flex flex-wrap gap-2">{actions}</div> : null}
      </div>
    </li>
  );
}

/** Price pin on the results map. Decorative — the list carries the same info. */
export function MapPin({ label, selected }: { label: string; selected?: boolean }) {
  return (
    <span aria-hidden className="inline-flex flex-col items-center">
      <span
        className={cn(
          "rounded-full border px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap",
          selected ? "border-tm-ink bg-tm-ink text-white" : "border-tm-hairline-strong bg-tm-surface text-tm-ink",
        )}
      >
        {label}
      </span>
      <span className="h-2 w-0.5 bg-tm-ink" />
    </span>
  );
}

/* ── Odds and ends ────────────────────────────────────────────────────── */

interface ChatBubbleProps {
  children: ReactNode;
  /** incoming = grey, left tail; outgoing = green, right tail */
  direction?: "incoming" | "outgoing";
  /** Sender / time line above the bubble */
  meta?: string;
}

/** SMS bubble for previews (invoice text, arrival text). */
export function ChatBubble({ children, direction = "incoming", meta }: ChatBubbleProps) {
  const outgoing = direction === "outgoing";
  return (
    <div className={cn("flex flex-col", outgoing ? "items-end" : "items-start")}>
      {meta ? <p className="mb-1 text-[12px] text-tm-subtle">{meta}</p> : null}
      <p
        className={cn(
          "max-w-[292px] px-4 py-3 text-tm-small leading-[21px]",
          outgoing ? "rounded-[18px_18px_5px_18px] bg-tm-cta text-white" : cn("rounded-[18px_18px_18px_5px] bg-tm-fill text-tm-ink", onSoft),
        )}
      >
        {children}
      </p>
    </div>
  );
}

/** 116×56 partner logo tile ("Works with"). Pass an <img> or inline SVG with its own alt/label. */
export function LogoTile({ children, name }: { children: ReactNode; name: string }) {
  return (
    <li className="flex h-14 w-[116px] items-center justify-center rounded-[16px] border border-tm-hairline bg-tm-surface px-4" title={name}>
      {children}
    </li>
  );
}

export function LogoRow({ children, label = "Works with" }: { children: ReactNode; label?: string }) {
  return (
    <ul aria-label={label} className="flex flex-wrap gap-3">
      {children}
    </ul>
  );
}

/** Square photo tile with caption (Recent work). Use a real <img> with alt as `children`. */
export function MediaTile({ children, caption }: { children?: ReactNode; caption: string }) {
  return (
    <figure className="m-0">
      <div className={cn("aspect-square overflow-hidden rounded-tm-card bg-tm-fill", onSoft)}>{children}</div>
      <figcaption className="mt-2 text-[14px] font-medium">{caption}</figcaption>
    </figure>
  );
}

interface EmptyStateProps {
  title: string;
  body?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, body, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center gap-1.5 rounded-tm-card bg-tm-fill px-6 py-10 text-center", onSoft, className)}>
      <span aria-hidden className="mb-2 inline-flex size-14 items-center justify-center rounded-full bg-tm-surface text-tm-muted">
        <Icon name="search" size={26} />
      </span>
      <p className="text-tm-body font-medium">{title}</p>
      {body ? <p className="max-w-[320px] text-[14px] text-tm-muted">{body}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}
