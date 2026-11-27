import { useId, type ComponentProps, type ReactNode } from "react";
import { Button } from "./Button";
import { cn, focusRing, onSoft } from "./cn";
import { Icon, type IconName } from "./Icon";

/* ── Field wrapper ────────────────────────────────────────────────────── */

interface FieldProps {
  label: string;
  /** Render-prop receives the ids to wire into the control */
  children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode;
  hint?: string;
  error?: string;
  /** Visually hide the label (still read by screen readers) */
  hideLabel?: boolean;
  className?: string;
}

/** Label + control + hint/error, with aria wiring done for you. */
export function Field({ label, children, hint, error, hideLabel, className }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className={cn("text-[14px] font-medium text-tm-muted", hideLabel && "sr-only")}>
        {label}
      </label>
      <div className={hideLabel ? undefined : "mt-2"}>{children({ id, describedBy, invalid: !!error })}</div>
      {error ? (
        <p id={errorId} className="mt-2 flex items-center gap-1.5 text-[14px] text-tm-danger-text">
          <Icon name="alert" size={16} />
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={hintId} className="mt-2 text-[14px] text-tm-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const control = cn(
  "box-border w-full rounded-tm-control border-[1.5px] border-transparent bg-tm-fill px-4 text-tm-body text-tm-ink",
  "placeholder:text-tm-subtle focus:border-tm-cta focus:bg-tm-fill-button focus:outline-none",
  "aria-invalid:border-tm-danger-text disabled:opacity-60",
  onSoft,
);

type InputProps = Omit<ComponentProps<"input">, "id"> & { label: string; hint?: string; error?: string; hideLabel?: boolean; leadingIcon?: IconName; containerClassName?: string };

export function TextInput({ label, hint, error, hideLabel, leadingIcon, containerClassName, className, ...input }: InputProps) {
  return (
    <Field label={label} hint={hint} error={error} hideLabel={hideLabel} className={containerClassName}>
      {({ id, describedBy, invalid }) => (
        <div className="relative">
          {leadingIcon ? <Icon name={leadingIcon} size={20} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-tm-muted" /> : null}
          <input
            id={id}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            className={cn(control, "min-h-14", leadingIcon && "pl-11", className)}
            {...input}
          />
        </div>
      )}
    </Field>
  );
}

type TextareaProps = Omit<ComponentProps<"textarea">, "id"> & { label: string; hint?: string; error?: string; containerClassName?: string };

export function Textarea({ label, hint, error, containerClassName, className, rows = 4, ...rest }: TextareaProps) {
  return (
    <Field label={label} hint={hint} error={error} className={containerClassName}>
      {({ id, describedBy, invalid }) => (
        <textarea
          id={id}
          rows={rows}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          className={cn(control, "block min-h-[120px] resize-y py-3.5 leading-[1.45]", className)}
          {...rest}
        />
      )}
    </Field>
  );
}

type PhoneInputProps = Omit<InputProps, "type" | "leadingIcon"> & { countryCode?: string };

/** "+61" prefix + mobile number. */
export function PhoneInput({ label, hint, error, hideLabel, countryCode = "+61", containerClassName, className, ...input }: PhoneInputProps) {
  return (
    <Field label={label} hint={hint} error={error} hideLabel={hideLabel} className={containerClassName}>
      {({ id, describedBy, invalid }) => (
        <div className="flex gap-2.5">
          <span className={cn("inline-flex min-h-14 items-center rounded-tm-control bg-tm-fill px-3.5 text-tm-body font-medium", onSoft)} aria-hidden>
            {countryCode}
          </span>
          <input
            id={id}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            className={cn(control, "min-h-14 flex-1 font-medium", className)}
            {...input}
            aria-label={`${label}, country code ${countryCode}`}
          />
        </div>
      )}
    </Field>
  );
}

type CheckboxProps = Omit<ComponentProps<"input">, "type" | "id"> & { children: ReactNode };

/** 24px checkbox with a wrapping label (consent lines). */
export function Checkbox({ children, className, ...input }: CheckboxProps) {
  const id = useId();
  return (
    <div className={cn("flex items-start gap-3", className)}>
      <span className="relative mt-0.5 inline-flex size-6 shrink-0">
        <input id={id} type="checkbox" className={cn("peer size-6 cursor-pointer appearance-none rounded-[6px] border-[1.75px] border-tm-hairline-strong bg-tm-surface checked:border-tm-cta checked:bg-tm-cta", focusRing)} {...input} />
        <Icon name="check" size={18} strokeWidth={2.25} className="pointer-events-none absolute inset-0 m-auto hidden text-white peer-checked:block" />
      </span>
      <label htmlFor={id} className="cursor-pointer text-[14px] leading-5 text-tm-muted">
        {children}
      </label>
    </div>
  );
}

/* ── Search bar (Find a tradie) ───────────────────────────────────────── */

interface SearchFieldProps extends Omit<ComponentProps<"input">, "id"> {
  label: string;
}

/** White 56px box with a small label above the value. */
export function SearchField({ label, className, ...input }: SearchFieldProps) {
  const id = useId();
  return (
    <div className={cn("flex min-h-14 min-w-0 flex-[1_1_180px] flex-col justify-center rounded-tm-control bg-tm-surface px-4 py-2 focus-within:outline-2 focus-within:outline-tm-cta", className)}>
      <label htmlFor={id} className="text-[13px] leading-[1.3] text-tm-muted">
        {label}
      </label>
      <input id={id} className="w-full bg-transparent text-tm-small font-medium leading-[1.4] text-tm-ink placeholder:text-tm-subtle focus:outline-none" {...input} />
    </div>
  );
}

interface SearchBarProps extends Omit<ComponentProps<"form">, "children"> {
  children: ReactNode;
  submitLabel?: string;
  /** Spoken name of the search form */
  label: string;
}

/** Row of SearchFields + Search button inside a fill panel. Wraps on phones. */
export function SearchBar({ children, submitLabel = "Search", label, className, ...form }: SearchBarProps) {
  return (
    <form role="search" aria-label={label} className={cn("flex flex-wrap gap-2 rounded-tm-card bg-tm-fill p-2", className)} {...form}>
      {children}
      <Button type="submit" size="lg" icon="search" className="flex-[1_1_140px] sm:flex-none">
        {submitLabel}
      </Button>
    </form>
  );
}
