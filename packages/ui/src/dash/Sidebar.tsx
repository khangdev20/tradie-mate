"use client";

// Dashboard sidebar (design/Site*.dc.html <aside>). React, token-based.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useState, type ReactNode } from "react";
import { cn, focusRing } from "../ds/cn";
import { Icon, type IconName } from "../ds/Icon";
import { dashboardNav } from "./nav";

interface DashboardLinks {
  editorHref: string;
  backHref: string;
}

const DashboardLinksContext = createContext<DashboardLinks | null>(null);

export function DashboardLinksProvider({ editorHref, backHref, children }: DashboardLinks & { children: ReactNode }) {
  return (
    <DashboardLinksContext.Provider value={{ editorHref, backHref }}>
      {children}
    </DashboardLinksContext.Provider>
  );
}

export function DashboardSidebar({ currentHref }: { currentHref?: string } = {}) {
  const links = useContext(DashboardLinksContext);
  return (
    <Sidebar
      groups={dashboardNav(links?.editorHref)}
      currentHref={currentHref}
      backHref={links?.backHref}
    />
  );
}

export interface SidebarItem {
  label: string;
  href: string;
  icon: IconName;
  /** number badge (green pill) */
  badge?: number;
  /** attention dot instead of a count */
  dot?: "warning" | "danger" | "positive";
  /** Show the current related page beneath this item when it is open. */
  related?: SidebarItem[];
}

export interface SidebarGroup {
  /** section label, e.g. "RUN THE BUSINESS" */
  label: string;
  items: SidebarItem[];
}

interface SidebarProps {
  groups: SidebarGroup[];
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

function NavItem({ item, active, related }: { item: SidebarItem; active: boolean; related?: SidebarItem }) {
  return (
    <li>
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "relative flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-tm-small transition-colors",
          active
            ? "bg-tm-surface font-medium text-tm-ink shadow-[inset_3px_0_0_0_var(--tm-cta)]"
            : "text-tm-muted hover:bg-tm-sidebar-hover",
          focusRing,
        )}
      >
        <Icon name={item.icon} size={20} aria-hidden className={active ? "text-tm-cta" : undefined} />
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
      {related ? <ul className="ml-3 border-l border-tm-hairline-strong pl-1"><NavItem item={related} active /></ul> : null}
    </li>
  );
}

export function Sidebar({ groups, backHref = "/", currentHref }: SidebarProps) {
  const pathname = usePathname();
  const active = currentHref ?? pathname;
  const [mobileOpen, setMobileOpen] = useState(false);
  return (
    <aside className="shrink-0 border-b border-tm-hairline-strong bg-tm-fill px-4 pt-4 pb-2 md:flex md:h-full md:w-[248px] md:flex-col md:overflow-y-auto md:border-b-0 md:border-r md:border-tm-hairline-strong md:pt-5">
      <div className="flex items-center justify-between gap-2">
        <SidebarBrand />
        <button
          type="button"
          aria-expanded={mobileOpen}
          aria-controls="dashboard-sidebar-navigation"
          onClick={() => setMobileOpen(!mobileOpen)}
          className={cn("min-h-11 rounded-tm-control px-3 text-tm-small font-medium md:hidden", focusRing)}
        >
          Menu
        </button>
      </div>
      <div id="dashboard-sidebar-navigation" className={cn("min-h-0 flex-1 flex-col md:flex", mobileOpen ? "flex" : "hidden")}>
        <nav aria-label="Business" className="mt-2 min-h-0 flex-1 overflow-y-auto p-0.5">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="px-3 pt-1.5 pb-0.5 text-[11px] font-semibold tracking-[0.8px] text-tm-muted">{group.label}</p>
              <ul>
                {group.items.map((item) => (
                  <NavItem key={item.href} item={item} active={item.href === active} related={item.related?.find(({ href }) => href === active)} />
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
      </div>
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

/**
 * App shell (Option B): full-height sidebar beside a column of
 * shell header + independently scrolling main content.
 */
export function DashLayout({
  header,
  sidebar,
  children,
}: {
  header?: ReactNode;
  sidebar: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col bg-tm-canvas font-[family-name:var(--font-inter)] text-tm-ink md:flex-row">
      <a href="#main" className={cn("sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-40 focus:rounded-tm-control focus:bg-tm-surface focus:px-4 focus:py-3", focusRing)}>Skip to content</a>
      {sidebar}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-tm-canvas">
        {header}
        <main id="main" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto px-4 py-8 outline-none sm:px-8 sm:py-11 xl:px-14">
          {children}
        </main>
      </div>
    </div>
  );
}
