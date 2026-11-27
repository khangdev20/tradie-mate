import type { ReactNode } from "react";
import { cn } from "./cn";
import { Icon, type IconName } from "./Icon";

export type CardTone = "soft" | "fill" | "surface" | "outline" | "forest" | "ctaTint";

const TONE: Record<CardTone, string> = {
  soft: "bg-tm-fill-soft",
  fill: "bg-tm-fill",
  surface: "bg-tm-surface",
  outline: "bg-tm-canvas border border-tm-hairline",
  forest: "bg-tm-forest text-white",
  ctaTint: "bg-tm-cta-tint text-tm-cta-tint-text",
};

interface CardProps {
  children: ReactNode;
  /** soft = feature card (#F1EFE8), fill = panel (#F3F2EE), surface = white mock */
  tone?: CardTone;
  /** feature = r24 p28, panel = r16 p28, mock = r20 p20, compact = r16 p20 */
  shape?: "feature" | "panel" | "mock" | "compact";
  /** Render as <article> when the card stands alone (pricing, tradie). */
  as?: "div" | "article" | "li";
  className?: string;
  "aria-labelledby"?: string;
}

const SHAPE = {
  feature: "rounded-tm-feature p-7",
  panel: "rounded-tm-card p-7",
  mock: "rounded-tm-mock p-5",
  compact: "rounded-tm-card p-5",
} as const;

/** Flat card: no shadow. */
export function Card({ children, tone = "soft", shape = "feature", as: Tag = "div", className, ...aria }: CardProps) {
  return (
    <Tag className={cn("box-border flex flex-col", TONE[tone], SHAPE[shape], className)} {...aria}>
      {children}
    </Tag>
  );
}

interface FeatureCardProps {
  title: string;
  body: ReactNode;
  icon?: IconName;
  /** "Replaces … the diary and a dozen texts" */
  replaces?: string;
  /** Illustration or app mock shown at the top */
  media?: ReactNode;
  headingLevel?: "h3" | "h4";
  className?: string;
}

export function FeatureCard({ title, body, icon, replaces, media, headingLevel: H = "h3", className }: FeatureCardProps) {
  return (
    <Card className={cn("gap-0", className)}>
      {media ? <div className="mb-5">{media}</div> : null}
      {icon ? (
        <span className="inline-flex size-11 items-center justify-center rounded-full bg-tm-surface text-tm-cta">
          <Icon name={icon} />
        </span>
      ) : null}
      <H className={cn("text-tm-h3", icon && "mt-4")}>{title}</H>
      <div className="mt-2 text-tm-body text-tm-muted">{body}</div>
      {replaces ? (
        <div className="mt-auto pt-5">
          <p className="border-t border-tm-hairline-on-fill pt-4 text-tm-small text-tm-muted">
            <span className="font-medium text-tm-ink">Replaces</span> {replaces}
          </p>
        </div>
      ) : null}
    </Card>
  );
}

/** White rounded surface for app screenshots inside a feature card. */
export function MockSurface({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <div className={cn("box-border rounded-tm-mock bg-tm-surface p-5 text-tm-ink", className)} role={label ? "img" : undefined} aria-label={label}>
      {children}
    </div>
  );
}

interface PhoneFrameProps {
  children: ReactNode;
  /** Spoken description of what the screen shows */
  label: string;
  width?: number;
  className?: string;
}

/** Simple phone outline for marketing mockups. Content is decorative; the label describes it. */
export function PhoneFrame({ children, label, width = 300, className }: PhoneFrameProps) {
  return (
    <figure role="img" aria-label={label} className={cn("m-0 shrink-0", className)} style={{ width }}>
      <div className="rounded-[44px] bg-tm-ink p-2.5">
        <div aria-hidden className="relative overflow-hidden rounded-[36px] bg-tm-canvas text-tm-ink">
          <div className="mx-auto mt-2 h-6 w-24 rounded-full bg-tm-ink" />
          <div className="px-4 pt-3 pb-6">{children}</div>
        </div>
      </div>
    </figure>
  );
}
