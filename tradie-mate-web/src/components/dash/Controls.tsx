"use client";

// Dashboard input controls: segmented, filter chip (with count), search, switch, fields.
import { useId, useRef, type ComponentProps, type KeyboardEvent, type ReactNode } from "react";
import { cn, focusRing } from "../ds/cn";
import { Icon } from "../ds/Icon";

/* ── Segmented (period switcher: 7 days / This month / 12 months) ── */

interface SegOption<T extends string> {
  value: T;
  label: string;
}
interface SegmentedProps<T extends string> {
  label: string;
  options: Array<SegOption<T>>;
  value: T;
  onChange: (v: T) => void;
  className?: string;
}

export function Segmented<T extends string>({ label, options, value, onChange, className }: SegmentedProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    const fwd = e.key === "ArrowRight" || e.key === "ArrowDown";
    const back = e.key === "ArrowLeft" || e.key === "ArrowUp";
    if (!fwd && !back) return;
    e.preventDefault();
    const n = (i + (fwd ? 1 : -1) + options.length) % options.length;
    onChange(options[n]!.value);
    refs.current[n]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex rounded-[10px] bg-tm-fill-button p-[3px]", className)}>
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
            tabIndex={on || (value == null && i === 0) ? 0 : -1}
            onKeyDown={(e) => onKey(e, i)}
            onClick={() => onChange(o.value)}
            className={cn(
              "min-h-11 flex-1 whitespace-nowrap rounded-[8px] px-3.5 text-[14px] transition-colors",
              on ? "bg-tm-surface font-medium text-tm-ink" : "text-tm-muted",
              focusRing,
            )}
          >
            {o.label}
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
      className={cn(
        "inline-flex min-h-10 items-center gap-2 rounded-full px-3.5 text-[14px] font-medium whitespace-nowrap transition-colors",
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
    <div className="relative">
      <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-tm-muted" />
      <input
        id={id}
        aria-label={label}
        className={cn(
          "h-11 w-[260px] max-w-full rounded-[10px] bg-tm-fill-button pl-10 pr-3.5 text-[14px] text-tm-ink",
          "placeholder:text-tm-subtle focus:bg-tm-hairline focus:outline-none",
          focusRing,
          className,
        )}
        {...input}
      />
    </div>
  );
}

/* ── Switch (44x26, on #2E6B45) ── */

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
      className={cn(
        "relative inline-flex h-[26px] w-11 shrink-0 items-center rounded-full transition-colors",
        checked ? "bg-tm-cta" : "bg-tm-hairline-strong",
        focusRing,
      )}
    >
      <span className={cn("absolute top-[3px] size-5 rounded-full bg-white transition-[left]", checked ? "left-[21px]" : "left-[3px]")} />
    </button>
  );
}

/* ── Field / Input / Textarea (48px fill, r10) ── */

const field = cn(
  "box-border w-full rounded-[10px] bg-tm-fill-button px-4 text-[15px] text-tm-ink",
  "placeholder:text-tm-subtle focus:bg-tm-hairline focus:outline-none",
  focusRing,
);

export function DashField({ label, children, hint }: { label: string; children: (id: string) => ReactNode; hint?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] text-tm-muted">
        {label}
      </label>
      {children(id)}
      {hint ? <p className="mt-1.5 text-[13px] text-tm-muted">{hint}</p> : null}
    </div>
  );
}

export function DashInput({ label, hint, className, ...input }: Omit<ComponentProps<"input">, "id"> & { label: string; hint?: string }) {
  return (
    <DashField label={label} hint={hint}>
      {(id) => <input id={id} className={cn(field, "h-12", className)} {...input} />}
    </DashField>
  );
}

export function DashTextarea({ label, hint, className, ...rest }: Omit<ComponentProps<"textarea">, "id"> & { label: string; hint?: string }) {
  return (
    <DashField label={label} hint={hint}>
      {(id) => <textarea id={id} className={cn(field, "min-h-[84px] resize-y py-3 leading-[22px]", className)} {...rest} />}
    </DashField>
  );
}
