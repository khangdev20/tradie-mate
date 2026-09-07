"use client";

import { useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/icons";

const NAV_LINKS = [
  { href: "/#features", label: "Features" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/marketplace", label: "Marketplace" },
  { href: "/enterprise", label: "Enterprise" },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="fixed top-0 inset-x-0 z-50 bg-base border-b border-line">
      <nav className="flex justify-between items-center px-page-mobile md:px-page h-16 w-full max-w-6xl mx-auto">
        <Link
          href="/"
          className="flex items-center gap-2 font-semibold text-[18px] tracking-tight text-ink"
          onClick={() => setOpen(false)}
        >
          <span className="flex items-center justify-center w-8 h-8 rounded-sm bg-cta text-white">
            <Icon name="wrench" size={18} />
          </span>
          TradieMate
        </Link>

        <div className="hidden md:flex items-center gap-8">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-caption text-ink-muted hover:text-cta transition-colors font-medium uppercase tracking-[0.04em]"
            >
              {link.label}
            </Link>
          ))}
        </div>

        <div className="hidden md:flex items-center gap-3">
          <Link href="/#cta" className="btn btn-o btn-sm">
            Get the app
          </Link>
          <Link href="/#cta" className="btn btn-p btn-sm">
            Download Free
          </Link>
        </div>

        <button
          className="md:hidden flex items-center justify-center w-11 h-11 text-ink"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <Icon name={open ? "close" : "menu"} size={24} />
        </button>
      </nav>

      {open && (
        <div className="md:hidden bg-base border-t border-line px-page-mobile pb-6 pt-2">
          <div className="flex flex-col">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="py-3 border-b border-line text-item text-ink"
              >
                {link.label}
              </Link>
            ))}
          </div>
          <Link href="/#cta" className="btn btn-p btn-block mt-4" onClick={() => setOpen(false)}>
            Download Free
          </Link>
        </div>
      )}
    </header>
  );
}
