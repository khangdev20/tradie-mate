// Website blocks for the Puck editor. Each block is a plain React component
// built from the ds/ design system so the output matches /design tokens.
// These render both inside the Puck canvas and in <Render> on the public page.
import type { ReactNode } from "react";
import { ButtonLink, Rating, Section, SectionHeader, SiteEyebrow, Card } from "@tradiemate/ui";

/* ── Hero ── */
export interface HeroProps {
  eyebrow?: string;
  title: string;
  lead?: string;
  ctaLabel?: string;
  ctaHref?: string;
}
export function Hero({ eyebrow, title, lead, ctaLabel, ctaHref }: HeroProps) {
  return (
    <Section tone="soft" grid>
      {eyebrow ? <SiteEyebrow>{eyebrow}</SiteEyebrow> : null}
      <h1 className="mt-4 max-w-[640px] text-tm-hero text-balance">{title}</h1>
      {lead ? <p className="mt-5 max-w-[520px] text-tm-lead text-tm-muted">{lead}</p> : null}
      {ctaLabel ? (
        <div className="mt-8">
          <ButtonLink href={ctaHref || "#"} size="xl">
            {ctaLabel}
          </ButtonLink>
        </div>
      ) : null}
    </Section>
  );
}

/* ── Services / price list ── */
export interface ServiceItem {
  name: string;
  price?: string;
  detail?: string;
}
export interface ServicesProps {
  title: string;
  items: ServiceItem[];
}
export function Services({ title, items }: ServicesProps) {
  return (
    <Section>
      <SectionHeader title={title} />
      <ul className="mt-8 border-t border-tm-hairline">
        {(items ?? []).map((it, i) => (
          <li key={i} className="flex items-baseline gap-4 border-b border-tm-hairline py-3.5">
            <span className="text-tm-body font-medium">{it.name}</span>
            {it.detail ? <span className="text-[14px] text-tm-muted">{it.detail}</span> : null}
            <span className="ml-auto text-tm-body font-semibold tabular-nums">{it.price}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* ── Reviews ── */
export interface ReviewItem {
  quote: string;
  author: string;
  rating: number;
}
export interface ReviewsProps {
  title: string;
  items: ReviewItem[];
}
export function Reviews({ title, items }: ReviewsProps) {
  return (
    <Section tone="soft">
      <SectionHeader title={title} />
      <div className="mt-8 grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-4">
        {(items ?? []).map((r, i) => (
          <Card key={i} tone="surface" shape="compact">
            <Rating value={r.rating} stars />
            <p className="mt-3 text-tm-body">{r.quote}</p>
            <p className="mt-2 text-[14px] font-medium text-tm-muted">{r.author}</p>
          </Card>
        ))}
      </div>
    </Section>
  );
}

/* ── Contact / book ── */
export interface ContactProps {
  title: string;
  body?: string;
  ctaLabel?: string;
  ctaHref?: string;
}
export function Contact({ title, body, ctaLabel, ctaHref }: ContactProps) {
  return (
    <Section tone="forest" grid>
      <SectionHeader onDark title={title} lead={body} align="center" />
      {ctaLabel ? (
        <div className="mt-7 flex justify-center">
          <ButtonLink href={ctaHref || "#"} variant="onForest" size="xl">
            {ctaLabel}
          </ButtonLink>
        </div>
      ) : null}
    </Section>
  );
}

/** Wrapper so <Render> output gets the canvas background/text colour. */
export function SiteCanvas({ children }: { children: ReactNode }) {
  return <div className="bg-tm-canvas text-tm-ink">{children}</div>;
}
