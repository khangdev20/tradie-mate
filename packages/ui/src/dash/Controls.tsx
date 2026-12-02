"use client";

// Dashboard input controls: segmented, filter chip (with count), search, switch, fields.
import { useId, useRef, type ComponentProps, type KeyboardEvent, type ReactNode } from "react";
import { cn, focusRing } from "../ds/cn";
import { Icon } from "../ds/Icon";

/* ── Segmented (period switcher: 7 days / This month / 12 months) ── */

interface SegOption<T extends string> {
  value: T;
  label: string;
  /** optional trailing count (Site* filter segs) */
  count?: number;
}
interface SegmentedProps<T extends string> {
  label: string;
  "aria-describedby"?: string;
  options: Array<SegOption<T>>;
  value: T;
  onChange?: (v: T) => void;
  className?: string;
}

export function Segmented<T extends string>({ label, "aria-describedby": describedBy, options, value, onChange, className }: SegmentedProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    const fwd = e.key === "ArrowRight" || e.key === "ArrowDown";
    const back = e.key === "ArrowLeft" || e.key === "ArrowUp";
    if (!onChange || (!fwd && !back)) return;
    e.preventDefault();
    const n = (i + (fwd ? 1 : -1) + options.length) % options.length;
    onChange(options[n]!.value);
    refs.current[n]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} aria-describedby={describedBy} className={cn("tm-seg flex flex-wrap rounded-lg bg-tm-fill-button p-0.5", className)}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            aria-disabled={!onChange || undefined}
            tabIndex={on || (value == null && i === 0) ? 0 : -1}
            onKeyDown={(e) => onKey(e, i)}
            onClick={onChange ? () => onChange(o.value) : undefined}
            data-on={on}
            className={cn(
              "tm-seg-btn min-h-8 pointer-coarse:min-h-11 flex-1 whitespace-nowrap rounded-md px-3 text-[13px] transition-colors motion-reduce:transition-none",
              on ? "bg-tm-surface font-medium text-tm-ink" : "text-tm-muted",
              focusRing,
            )}
          >
            {o.label}
            {o.count != null ? <span className="tm-seg-count ml-1 font-normal opacity-60">{o.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/* ── Filter chip with count ── */

interface FilterChipCountProps {
  children: ReactNode;
  count: number;
  selected: boolean;
  onSelect: () => void;
}

export function FilterChipCount({ children, count, selected, onSelect }: FilterChipCountProps) {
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
      <span className={cn("font-normal", selected ? "text-white/60" : "text-tm-subtle")}>{count}</span>
    </button>
  );
}

/* ── Search input (44px, leading icon) ── */

interface SearchInputProps extends Omit<ComponentProps<"input">, "id"> {
  label: string;
}

export function SearchInput({ label, className, ...input }: SearchInputProps) {
  const id = useId();
  return (
    <div className="tm-search relative">
      <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-tm-muted" />
      <input
        id={id}
        aria-label={label}
        className={cn(
          "tm-input h-11 w-[260px] max-w-full rounded-[10px] bg-tm-fill-button pl-10 pr-3.5 text-[14px] text-tm-ink",
          "placeholder:text-tm-subtle focus:bg-tm-hairline",
          focusRing,
          className,
        )}
        {...input}
      />
    </div>
  );
}

/* ── Switch (44×26 visual, 44×44 target) ── */

interface DashSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Accessible name */
  label: string;
}

export function DashSwitch({ checked, onChange, label }: DashSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative inline-flex h-11 w-11 shrink-0 items-center rounded-full", focusRing)}
    >
      <span aria-hidden className={cn("relative h-[26px] w-full rounded-full", checked ? "bg-tm-cta" : "bg-tm-hairline-strong")}>
        <span className={cn("absolute top-[3px] size-5 rounded-full bg-tm-surface", checked ? "left-[21px]" : "left-[3px]")} />
      </span>
    </button>
  );
}

/* ── Field / Input / Textarea (default 48px fill; sm = 40px for pointer-first forms) ── */

export type DashInputSize = "md" | "sm";

const field = cn(
  "tm-input box-border w-full bg-tm-fill-button text-tm-ink",
  "placeholder:text-tm-subtle focus:bg-tm-hairline",
  focusRing,
);

const FIELD_SIZE: Record<DashInputSize, string> = {
  md: "h-12 rounded-[10px] px-4 text-[15px]",
  /** Sign-in and other mouse-first forms; rises to 44px on coarse pointers (ADR-0019). */
  sm: "h-10 pointer-coarse:h-11 rounded-lg px-3 text-[14px]",
};

export function DashField({ label, children, hint }: { label: string; children: (id: string, hintId?: string) => ReactNode; hint?: string }) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={id} className="tm-field-label mb-1.5 block text-[13px] font-medium text-tm-muted">
        {label}
      </label>
      {children(id, hintId)}
      {hint ? <p id={hintId} className="tm-field-hint mt-1.5 text-[13px] text-tm-muted">{hint}</p> : null}
    </div>
  );
}

export function DashInput({
  label,
  hint,
  size = "md",
  className,
  "aria-describedby": describedBy,
  ...input
}: Omit<ComponentProps<"input">, "id" | "size"> & { label: string; hint?: string; size?: DashInputSize }) {
  return (
    <DashField label={label} hint={hint}>
      {(id, hintId) => {
        const described = [hintId, describedBy].filter(Boolean).join(" ") || undefined;
        return <input id={id} aria-describedby={described} className={cn(field, FIELD_SIZE[size], className)} {...input} />;
      }}
    </DashField>
  );
}

export function DashTextarea({ label, hint, className, ...rest }: Omit<ComponentProps<"textarea">, "id"> & { label: string; hint?: string }) {
  return (
    <DashField label={label} hint={hint}>
      {(id, hintId) => <textarea id={id} aria-describedby={hintId} className={cn(field, "tm-textarea min-h-[84px] resize-y py-3 leading-[22px]", className)} {...rest} />}
    </DashField>
  );
}
