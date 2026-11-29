"use client";

// Dashboard sidebar (design/Site*.dc.html <aside>). React, token-based.
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn, focusRing } from "../ds/cn";
import { Icon, type IconName } from "../ds/Icon";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

export interface SidebarItem {
  label: string;
  href: string;
  icon: IconName;
  /** number badge (green pill) */
  badge?: number;
  /** attention dot instead of a count */
  dot?: "warning" | "danger" | "positive";
}

export interface SidebarGroup {
  /** section label, e.g. "RUN THE BUSINESS" */
  label: string;
  items: SidebarItem[];
}

interface SidebarProps {
  groups: SidebarGroup[];
  workspace: { name: string; initials: string; meta: string; href: string };
  /** "Back to the app" target */
  backHref?: string;
  /** Override active detection */
  currentHref?: string;
}

const DOT: Record<NonNullable<SidebarItem["dot"]>, string> = {
  positive: "bg-tm-cta",
  warning: "bg-tm-warn-dot",
  danger: "bg-tm-danger-dot",
};

function NavItem({ item, active }: { item: SidebarItem; active: boolean }) {
  return (
    <li>
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-tm-small transition-colors",
          active ? "bg-tm-surface font-medium text-tm-ink" : "text-tm-muted hover:bg-tm-sidebar-hover",
          focusRing,
        )}
      >
        <Icon name={item.icon} size={20} aria-hidden />
        <span className="flex-1">{item.label}</span>
        {item.badge != null ? (
          <span className="rounded-full bg-tm-cta px-2 py-0.5 text-[12px] font-semibold text-white">
            {item.badge}
            <span className="sr-only"> new</span>
          </span>
        ) : item.dot ? (
          <>
            <span aria-hidden className={cn("size-2 rounded-full", DOT[item.dot])} />
            <span className="sr-only">needs attention</span>
          </>
        ) : null}
      </Link>
    </li>
  );
}

export function Sidebar({ groups, workspace, backHref = "/", currentHref }: SidebarProps) {
  const pathname = usePathname();
  const active = currentHref ?? pathname;
  return (
    <aside className="flex w-[248px] shrink-0 flex-col bg-tm-fill px-4 pt-6 pb-4">
      <SidebarBrand />
      <WorkspaceSwitcher {...workspace} />
      <nav aria-label="Business" className="mt-4 flex min-h-0 flex-1 flex-col gap-px overflow-y-auto">
        {groups.map((g) => (
          <div key={g.label}>
            <p className="px-3 pt-3.5 pb-1 text-[11px] font-semibold tracking-[0.8px] text-tm-muted">{g.label}</p>
            <ul className="flex flex-col gap-px">
              {g.items.map((it) => (
                <NavItem key={it.href} item={it} active={it.href === active} />
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <Link
        href={backHref}
        className={cn("mt-1 flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-tm-small text-tm-muted hover:bg-tm-sidebar-hover", focusRing)}
      >
        <Icon name="chevronLeft" size={20} aria-hidden />
        Back to the app
      </Link>
    </aside>
  );
}

function SidebarBrand() {
  return (
    <div className="flex items-center gap-2.5 px-3">
      <span aria-hidden className="inline-flex size-[34px] shrink-0 items-center justify-center rounded-[10px] bg-tm-cta text-white">
        <Icon name="briefcase" size={18} />
      </span>
      <span className="leading-tight">
        <span className="block text-[16px] font-semibold tracking-[-0.2px]">TradieMate</span>
        <span className="block text-[12px] text-tm-muted">Business</span>
      </span>
    </div>
  );
}

/** Wrapper that places the sidebar beside scrolling main content. */
export function DashLayout({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-screen bg-tm-canvas text-tm-ink">
      {sidebar}
      <main id="main" className="min-w-0 flex-1 overflow-x-hidden px-6 py-8 sm:px-10 sm:py-11">
        {children}
      </main>
    </div>
  );
}
