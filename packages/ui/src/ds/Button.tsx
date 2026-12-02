import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn, focusRing, focusRingOnDark, onSoft } from "./cn";
import { Icon, type IconName } from "./Icon";

export type ButtonVariant = "primary" | "secondary" | "outline" | "text" | "onForest" | "outlineOnForest";
/** xl = 56px radius 16 (marketing), lg = 56px radius 12 (forms/panels), sm = 38px radius 8 (panel/sign-in; ≥44px on touch) */
export type ButtonSize = "xl" | "lg" | "sm";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-tm-cta text-white hover:bg-tm-cta-hover",
  secondary: `bg-tm-fill-soft text-tm-ink hover:bg-tm-hairline ${onSoft}`,
  outline: "bg-transparent text-tm-ink border border-tm-hairline-strong hover:bg-tm-fill",
  text: "bg-transparent text-tm-cta hover:underline underline-offset-4 px-0!",
  onForest: "bg-white text-tm-forest hover:bg-tm-on-forest-muted",
  outlineOnForest: "bg-transparent text-white border border-white/40 hover:bg-white/10",
};

const SIZE: Record<ButtonSize, string> = {
  xl: "min-h-14 px-8 rounded-[16px] text-tm-body",
  lg: "min-h-14 px-6 rounded-tm-control text-tm-body",
  /** Pointer-first denser control; rises to 44px on coarse pointers (ADR-0019). */
  sm: "min-h-[38px] pointer-coarse:min-h-11 px-4 rounded-lg text-[14px]",
};

interface SharedProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  iconPosition?: "start" | "end";
  fullWidth?: boolean;
  children: ReactNode;
  className?: string;
}

function classes({ variant = "primary", size = "lg", fullWidth, className }: SharedProps) {
  const onDark = variant === "onForest" || variant === "outlineOnForest";
  return cn(
    "tm-btn inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap select-none",
    "transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed aria-disabled:opacity-45",
    VARIANT[variant],
    SIZE[size],
    fullWidth && "w-full",
    onDark ? focusRingOnDark : focusRing,
    className,
  );
}

function markerAttrs({ variant = "primary", size = "lg" }: Pick<SharedProps, "variant" | "size">) {
  return { "data-variant": variant, "data-size": size } as const;
}

function Content({ icon, iconPosition = "start", children }: SharedProps) {
  const glyph = icon ? <Icon name={icon} size={18} strokeWidth={2} /> : null;
  return (
    <>
      {iconPosition === "start" && glyph}
      {children}
      {iconPosition === "end" && glyph}
    </>
  );
}

export type ButtonProps = SharedProps &
  Omit<ComponentProps<"button">, "children" | "className"> & {
    loading?: boolean;
  };

/** Action button. Use ButtonLink when it navigates. */
export function Button({ variant, size, icon, iconPosition, fullWidth, children, className, loading, disabled, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={classes({ variant, size, fullWidth, className, children })}
      {...markerAttrs({ variant, size })}
      {...rest}
    >
      {loading ? <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" aria-hidden /> : null}
      <Content icon={loading ? undefined : icon} iconPosition={iconPosition}>
        {children}
      </Content>
    </button>
  );
}

export type ButtonLinkProps = SharedProps & Omit<ComponentProps<typeof Link>, "children" | "className">;

/** Looks like a button, behaves like a link (`next/link`). */
export function ButtonLink({ variant, size, icon, iconPosition, fullWidth, children, className, ...rest }: ButtonLinkProps) {
  return (
    <Link className={classes({ variant, size, fullWidth, className, children })} {...markerAttrs({ variant, size })} {...rest}>
      <Content icon={icon} iconPosition={iconPosition}>
        {children}
      </Content>
    </Link>
  );
}

export type IconButtonProps = Omit<ComponentProps<"button">, "children" | "aria-label"> & {
  icon: IconName;
  /** Required: icon-only controls need a name. */
  "aria-label": string;
  appearance?: "plain" | "soft";
};

/** 44px icon-only button. */
export function IconButton({ icon, appearance = "plain", className, type = "button", ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "tm-icon-btn inline-flex size-11 items-center justify-center rounded-tm-control text-tm-ink transition-colors",
        appearance === "soft" ? cn("rounded-full bg-tm-fill hover:bg-tm-fill-button", onSoft) : "hover:bg-tm-fill",
        focusRing,
        className,
      )}
      {...rest}
    >
      <Icon name={icon} />
    </button>
  );
}
