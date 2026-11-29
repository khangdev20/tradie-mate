import Link from "next/link";
import type { ReactNode } from "react";
import { cn, focusRing, Icon } from "@tradiemate/ui";

export { Container, Section, SectionHeader, SiteEyebrow as Eyebrow, type SectionTone } from "@tradiemate/ui";

interface DisplayProps {
  children: ReactNode;
  className?: string;
  id?: string;
}

/** Page H1 (64px desktop, 40px phone). One per page. */
export function Display({ children, className, id }: DisplayProps) {
  return (
    <h1 id={id} className={cn("text-tm-hero text-balance", className)}>
      {children}
    </h1>
  );
}

export { BackLink } from "@tradiemate/ui";

/** Wordmark used in the header and footer. */
export function Wordmark({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex min-h-11 items-center gap-2.5 text-[20px] font-semibold tracking-[-0.4px] text-tm-ink", focusRing, className)}>
      <span aria-hidden className="inline-flex size-8 items-center justify-center rounded-[10px] bg-tm-cta text-white">
        <Icon name="check" size={20} strokeWidth={2.25} />
      </span>
      TradieMate
    </Link>
  );
}
