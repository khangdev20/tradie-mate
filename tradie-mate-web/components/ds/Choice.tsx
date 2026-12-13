"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn, focusRing, onSoft, Icon, type IconName } from "@tradiemate/ui";

export interface Option<T extends string> {
  value: T;
  label: string;
  /** Second line (RadioList) */
  description?: string;
  icon?: IconName;
}

/** Arrow-key roving focus for radio groups (WAI-ARIA radio pattern). */
function useRoving<T extends string>(options: Array<Option<T>>, value: T | null, onChange: (v: T) => void) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKeyDown = (e: KeyboardEvent, index: number) => {
    const forward = e.key === "ArrowRight" || e.key === "ArrowDown";
    const back = e.key === "ArrowLeft" || e.key === "ArrowUp";
    if (!forward && !back) return;
    e.preventDefault();
    const next = (index + (forward ? 1 : -1) + options.length) % options.length;
    onChange(options[next]!.value);
    refs.current[next]?.focus();
  };
  const tabIndex = (i: number) => {
    const selected = options.findIndex((o) => o.value === value);
    return (selected === -1 ? i === 0 : i === selected) ? 0 : -1;
  };
  return { refs, onKeyDown, tabIndex };
}

interface ChipGroupProps<T extends string> {
  /** Visible group label ("When suits you?") */
  label: string;
  hideLabel?: boolean;
  options: Array<Option<T>>;
  value: T | null;
  onChange: (value: T) => void;
  /** Error under the chips, tied to the group with aria-describedby */
  error?: string;
  className?: string;
}

/** Single-select chips (Today / Tomorrow / This week, trade picker). */
export function ChipGroup<T extends string>({ label, hideLabel, options, value, onChange, error, className }: ChipGroupProps<T>) {
  const { refs, onKeyDown, tabIndex } = useRoving(options, value, onChange);
  const labelId = useId();
  const errorId = `${labelId}-error`;
  return (
    <div className={cn("min-w-0", className)}>
      <p id={labelId} className={cn("mb-2 text-[14px] font-medium text-tm-muted", hideLabel && "sr-only")}>{label}</p>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        aria-describedby={error ? errorId : undefined}
        aria-invalid={error ? true : undefined}
        className="flex flex-wrap gap-2"
      >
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
              tabIndex={tabIndex(i)}
              onKeyDown={(e) => onKeyDown(e, i)}
              onClick={() => onChange(o.value)}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-full px-[18px] text-tm-small font-medium transition-colors",
                on ? "bg-tm-ink text-white" : cn("bg-tm-fill-soft text-tm-ink hover:bg-tm-hairline", onSoft),
                focusRing,
              )}
            >
              {o.icon ? <Icon name={o.icon} size={18} /> : null}
              {o.label}
            </button>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} className="mt-2 flex items-center gap-1.5 text-[14px] text-tm-danger-text">
          <Icon name="alert" size={16} />
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface FilterChipProps {
  children: ReactNode;
  pressed: boolean;
  onPressedChange: (next: boolean) => void;
  icon?: IconName;
}

/** Independent on/off filter (Available today, Documents checked). */
export function FilterChip({ children, pressed, onPressedChange, icon }: FilterChipProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => onPressedChange(!pressed)}
      className={cn(
        "inline-flex min-h-11 items-center gap-2 rounded-full px-[18px] text-[14px] font-medium whitespace-nowrap transition-colors",
        pressed ? "bg-tm-ink text-white" : cn("bg-tm-fill-soft text-tm-ink hover:bg-tm-hairline", onSoft),
        focusRing,
      )}
    >
      {pressed ? <Icon name="check" size={16} strokeWidth={2.25} /> : icon ? <Icon name={icon} size={16} /> : null}
      {children}
    </button>
  );
}

interface RadioListProps<T extends string> {
  label: string;
  options: Array<Option<T>>;
  value: T | null;
  onChange: (value: T) => void;
  className?: string;
}

/** Stacked radio rows inside a fill panel ("Pay with: Card / Apple Pay / PayID"). */
export function RadioList<T extends string>({ label, options, value, onChange, className }: RadioListProps<T>) {
  const { refs, onKeyDown, tabIndex } = useRoving(options, value, onChange);
  const labelId = useId();
  return (
    <div className={cn("min-w-0", className)}>
      <p id={labelId} className="mb-2 text-[14px] font-medium text-tm-muted">{label}</p>
      <div role="radiogroup" aria-labelledby={labelId} className={cn("overflow-hidden rounded-tm-card bg-tm-fill", onSoft)}>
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
              tabIndex={tabIndex(i)}
              onKeyDown={(e) => onKeyDown(e, i)}
              onClick={() => onChange(o.value)}
              className={cn(
                "flex min-h-14 w-full items-center gap-3 px-4 text-left text-tm-body font-medium [&+&]:border-t [&+&]:border-tm-hairline",
                "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tm-cta",
              )}
            >
              {o.icon ? <Icon name={o.icon} size={22} className="shrink-0 text-tm-muted" /> : null}
              <span className="min-w-0 flex-1">
                {o.label}
                {o.description ? <span className="block text-[14px] font-normal text-tm-muted">{o.description}</span> : null}
              </span>
              <span aria-hidden className={cn("inline-flex size-[22px] shrink-0 items-center justify-center rounded-full border-[1.75px]", on ? "border-tm-cta" : "border-tm-hairline")}>
                <span className={cn("size-[11px] rounded-full", on ? "bg-tm-cta" : "bg-transparent")} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
