import Link from "next/link";
import { cn, focusRing } from "@tradiemate/ui";
import { Container, Wordmark } from "./Layout";
import type { NavItem } from "./SiteHeader";

interface SiteFooterProps {
  links: NavItem[];
  /** Legal line, e.g. "TradieMate is a software platform. Tradies are independent businesses." */
  disclaimer?: string;
  /** Right-aligned note, e.g. "Made in Brisbane" */
  note?: string;
}

export function SiteFooter({ links, disclaimer, note }: SiteFooterProps) {
  return (
    <footer className="border-t border-tm-hairline pt-8 pb-10">
      <Container className="flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-[420px]">
            <Wordmark />
            {disclaimer ? <p className="mt-2 text-tm-small text-tm-muted">{disclaimer}</p> : null}
          </div>
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-x-7">
              {links.map((l) => (
                <li key={l.href}>
                  {/* 44px tall for touch (design shows 24px). */}
                  <Link href={l.href} className={cn("inline-flex min-h-11 items-center text-tm-small text-tm-muted hover:text-tm-ink", focusRing)}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        {note ? <p className="text-tm-caption text-tm-subtle">{note}</p> : null}
      </Container>
    </footer>
  );
}
