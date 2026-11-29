import type { ReactNode } from "react";
import { cn } from "./cn";

interface ContainerProps {
  children: ReactNode;
  /** 1120px (default) or 1440px (search results with map) */
  width?: "default" | "wide";
  className?: string;
}

export function Container({ children, width = "default", className }: ContainerProps) {
  return (
    <div className={cn("mx-auto box-border w-full px-5 sm:px-8", width === "wide" ? "max-w-[1440px]" : "max-w-[1120px]", className)}>
      {children}
    </div>
  );
}

export type SectionTone = "plain" | "soft" | "forest";

interface SectionProps {
  children: ReactNode;
  /** plain = page canvas, soft = #F1EFE8 band with hairlines, forest = dark green band */
  tone?: SectionTone;
  /** 44px graph-paper background */
  grid?: boolean;
  id?: string;
  /** id of the heading that names this section */
  labelledBy?: string;
  /** Vertical padding. Default "lg" (80px). */
  spacing?: "none" | "md" | "lg";
  width?: ContainerProps["width"];
  className?: string;
}

const TONE: Record<SectionTone, string> = {
  plain: "",
  soft: "bg-tm-fill-soft border-y border-tm-hairline [--tm-grid-color:var(--tm-grid-line-soft)]",
  forest: "bg-tm-forest text-white border-y border-tm-forest-line [--tm-grid-color:var(--tm-forest-line)]",
};

export function Section({ children, tone = "plain", grid, id, labelledBy, spacing = "lg", width, className }: SectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      data-tone={tone}
      className={cn(
        "relative",
        TONE[tone],
        grid && "tm-grid",
        spacing === "lg" && "py-[72px] sm:py-20",
        spacing === "md" && "py-10 sm:py-14",
        className,
      )}
    >
      <Container width={width}>{children}</Container>
    </section>
  );
}

interface EyebrowProps {
  children: ReactNode;
  onDark?: boolean;
  className?: string;
}

/** Small uppercase kicker above a heading ("FOR INDEPENDENT TRADIES IN AUSTRALIA"). */
export function SiteEyebrow({ children, onDark, className }: EyebrowProps) {
  return (
    <p className={cn("text-[14px] font-medium uppercase tracking-[0.3px]", onDark ? "text-tm-on-forest-muted" : "text-tm-muted", className)}>
      {children}
    </p>
  );
}

interface SectionHeaderProps {
  title: ReactNode;
  eyebrow?: ReactNode;
  lead?: ReactNode;
  /** Heading level. Default h2. */
  as?: "h2" | "h3";
  id?: string;
  onDark?: boolean;
  align?: "start" | "center";
  /** Right-side slot (e.g. "See all" link) */
  action?: ReactNode;
  className?: string;
}

export function SectionHeader({ title, eyebrow, lead, as: H = "h2", id, onDark, align = "start", action, className }: SectionHeaderProps) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-6", align === "center" && "justify-center text-center", className)}>
      <div className={cn("max-w-[760px]", align === "center" && "mx-auto")}>
        {eyebrow ? <SiteEyebrow onDark={onDark} className="mb-3">{eyebrow}</SiteEyebrow> : null}
        <H id={id} className={cn(H === "h2" ? "text-tm-h2" : "text-tm-h3", "text-balance", onDark && "text-white")}>
          {title}
        </H>
        {lead ? <p className={cn("mt-4 text-tm-lead", onDark ? "text-tm-on-forest-muted" : "text-tm-muted")}>{lead}</p> : null}
      </div>
      {action}
    </div>
  );
}
