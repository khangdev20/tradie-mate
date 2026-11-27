"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { ButtonLink } from "./Button";
import { cn, focusRing } from "./cn";
import { Icon } from "./Icon";
import { Container, Wordmark } from "./Layout";

export interface NavItem {
  label: string;
  href: string;
}

interface SiteHeaderProps {
  links: NavItem[];
  cta?: NavItem;
  /** Override active detection (otherwise matched against the current path) */
  currentHref?: string;
}

/** Wordmark, primary nav and CTA. Collapses into a disclosure menu under 768px. */
export function SiteHeader({ links, cta, currentHref }: SiteHeaderProps) {
  const pathname = usePathname();
  const active = currentHref ?? pathname;
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const linkClass = (href: string) =>
    cn(
      "inline-flex min-h-11 items-center text-tm-small transition-colors",
      href === active ? "font-medium text-tm-ink" : "text-tm-muted hover:text-tm-ink",
      focusRing,
    );

  return (
    <header>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-tm-control focus:bg-tm-ink focus:px-4 focus:py-3 focus:text-white"
      >
        Skip to content
      </a>
      <Container className="flex min-h-20 items-center justify-between gap-3">
        <Wordmark />

        <nav aria-label="Primary" className="hidden items-center gap-8 md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className={linkClass(l.href)} aria-current={l.href === active ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
          {cta ? (
            <ButtonLink href={cta.href} size="sm" className="px-5">
              {cta.label}
            </ButtonLink>
          ) : null}
        </nav>

        <button
          ref={toggleRef}
          type="button"
          className={cn("inline-flex size-11 items-center justify-center rounded-tm-control text-tm-ink hover:bg-tm-fill md:hidden", focusRing)}
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((o) => !o)}
        >
          <Icon name={open ? "close" : "more"} strokeWidth={open ? 1.75 : 3} />
        </button>
      </Container>

      <div id={menuId} hidden={!open} className="border-t border-tm-hairline md:hidden">
        <Container>
          <nav aria-label="Primary mobile" className="flex flex-col py-2">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={cn(linkClass(l.href), "min-h-12 border-b border-tm-hairline text-tm-body")}
                aria-current={l.href === active ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                {l.label}
              </Link>
            ))}
            {cta ? (
              <ButtonLink href={cta.href} fullWidth className="mt-4 mb-2" onClick={() => setOpen(false)}>
                {cta.label}
              </ButtonLink>
            ) : null}
          </nav>
        </Container>
      </div>
    </header>
  );
}
