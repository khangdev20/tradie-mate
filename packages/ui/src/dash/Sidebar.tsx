"use client";

// Dashboard sidebar (design/Site*.dc.html <aside>). React, token-based.
// Two densities (ADR-0033): "os" = 224px compact control-panel rail with the
// org row on top; "comfortable" = 248px builder rail (unchanged).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useState, type ReactNode } from "react";
import { cn, focusRing } from "../ds/cn";
import { Icon, type IconName } from "../ds/Icon";
import { dashboardNav, dashboardWorkspace } from "./nav";
import { DashDensityProvider, type DashDensity } from "./density";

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

export function DashboardSidebar({
  currentHref,
  density = "comfortable",
  workspace,
  badges,
}: { currentHref?: string; density?: DashDensity; workspace?: SidebarWorkspace; badges?: SidebarBadges } = {}) {
  const links = useContext(DashboardLinksContext);
  return (
    <Sidebar
      groups={dashboardNav(links?.editorHref)}
      currentHref={currentHref}
      backHref={links?.backHref}
      density={density}
      workspace={workspace}
      badges={badges}
    />
  );
}

/** Workspace row at the top of the OS rail. Omit to show the design sample. */
export interface SidebarWorkspace {
  name: string;
  initials: string;
  /** Second line, e.g. "Owner". */
  meta?: string;
  href?: string;
}

/**
 * Badges keyed by item href: a number, or an attention dot tone. When given, it replaces
 * every item's built-in badge or dot, so `{}` shows none. Omit to keep the built-in ones.
 */
export type SidebarBadges = Record<string, number | NonNullable<SidebarItem["dot"]>>;

function applyBadges(groups: SidebarGroup[], badges: SidebarBadges | undefined): SidebarGroup[] {
  if (!badges) return groups;
  return groups.map((group) => ({
    ...group,
    items: group.items.map(({ badge: _badge, dot: _dot, ...item }) => {
      const value = badges[item.href];
      return typeof value === "number" ? { ...item, badge: value } : value ? { ...item, dot: value } : item;
    }),
  }));
}

export interface SidebarItem {
  label: string;
  href: string;
  icon: IconName;
  /** number badge (green pill in comfortable, plain count in OS) */
  badge?: number;
  /** attention dot instead of a count */
  dot?: "warning" | "danger" | "positive";
  /** Show the current related page beneath this item when it is open (comfortable only). */
  related?: SidebarItem[];
}

export interface SidebarGroup {
  /** section label, e.g. "Run the business" */
  label: string;
  items: SidebarItem[];
}

interface SidebarProps {
  groups: SidebarGroup[];
  /** "Back to the app" target */
  backHref?: string;
  /** Override active detection */
  currentHref?: string;
  density?: DashDensity;
  /** Real workspace for the OS rail; defaults to the design sample. */
  workspace?: SidebarWorkspace;
  /** Replaces the built-in badges when given. */
  badges?: SidebarBadges;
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

/* ── OS rail (Site* control-panel boards) ── */

function OsNavItem({ item, active }: { item: SidebarItem; active: boolean }) {
  return (
    <li>
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "tm-os-nv flex h-[30px] items-center gap-2 rounded-md px-2 text-[13px] text-tm-os-nav-text transition-colors",
          "pointer-coarse:min-h-11 max-md:min-h-11",
          active ? "bg-tm-os-nav-on font-medium" : "hover:bg-tm-os-nav-hover",
          focusRing,
        )}
      >
        <Icon name={item.icon} size={16} aria-hidden className={active ? "text-tm-cta" : "text-tm-os-nav-icon"} />
        <span className="flex-1 truncate">{item.label}</span>
        {item.badge != null ? (
          <span className="text-[12px] text-tm-os-nav-icon">
            {item.badge}
            <span className="sr-only"> new</span>
          </span>
        ) : item.dot ? (
          <>
            <span aria-hidden className={cn("size-[7px] rounded-full", item.dot === "warning" ? "bg-tm-os-tag-amber-dot" : DOT[item.dot])} />
            <span className="sr-only">needs attention</span>
          </>
        ) : null}
      </Link>
    </li>
  );
}

function OsSidebar({ groups, backHref = "/", currentHref, workspace = dashboardWorkspace }: SidebarProps) {
  const pathname = usePathname();
  const active = currentHref ?? pathname;
  const [mobileOpen, setMobileOpen] = useState(false);
  return (
    <aside className="tm-os-sb shrink-0 border-b border-tm-os-sidebar-line bg-tm-os-sidebar px-2.5 py-3 md:flex md:h-full md:w-[224px] md:flex-col md:overflow-y-auto md:border-b-0 md:border-r">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 px-2 pt-1 pb-2.5">
          <span aria-hidden className="inline-flex size-6 shrink-0 items-center justify-center rounded-[7px] bg-tm-cta text-tm-surface">
            <Icon name="briefcase" size={14} />
          </span>
          <span className="text-[14px] font-semibold">TradieMate</span>
        </div>
        <button
          type="button"
          aria-expanded={mobileOpen}
          aria-controls="dashboard-sidebar-navigation"
          onClick={() => setMobileOpen(!mobileOpen)}
          className={cn("min-h-11 rounded-md px-3 text-[13px] font-medium md:hidden", focusRing)}
        >
          Menu
        </button>
      </div>
      <div id="dashboard-sidebar-navigation" className={cn("min-h-0 flex-1 flex-col md:flex", mobileOpen ? "flex" : "hidden")}>
        <Link
          href={workspace.href ?? dashboardWorkspace.href}
          className={cn("flex min-h-10 items-center gap-2 rounded-lg px-2 hover:bg-tm-os-nav-hover", focusRing)}
        >
          <span aria-hidden className="inline-flex size-6 shrink-0 items-center justify-center rounded-[6px] bg-tm-workspace text-[10px] font-semibold text-tm-surface">
            {workspace.initials}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium leading-4">{workspace.name}</span>
            {workspace.meta ? <span className="block truncate text-[11px] leading-[14px] text-tm-os-muted">{workspace.meta}</span> : null}
          </span>
          <Icon name="chevronUpDown" size={14} aria-hidden className="shrink-0 text-tm-os-subtle" />
          <span className="sr-only">Business settings</span>
        </Link>
        <nav aria-label="Control panel" className="mt-0.5 flex min-h-0 flex-1 flex-col gap-px overflow-y-auto">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="px-2 pt-3.5 pb-1 text-[11px] font-semibold text-tm-os-group-label">{group.label}</p>
              <ul>
                {group.items.map((item) => (
                  <OsNavItem key={item.href} item={item} active={item.href === active} />
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <Link
          href={backHref}
          className={cn(
            "tm-os-nv mt-1 flex h-[30px] items-center gap-2 rounded-md px-2 text-[13px] text-tm-os-nav-text hover:bg-tm-os-nav-hover",
            "pointer-coarse:min-h-11 max-md:min-h-11",
            focusRing,
          )}
        >
          <Icon name="chevronLeft" size={16} aria-hidden className="text-tm-os-nav-icon" />
          Back to the app
        </Link>
      </div>
    </aside>
  );
}

export function Sidebar({ groups: baseGroups, backHref = "/", currentHref, density = "comfortable", workspace, badges }: SidebarProps) {
  const pathname = usePathname();
  const active = currentHref ?? pathname;
  const [mobileOpen, setMobileOpen] = useState(false);
  const groups = applyBadges(baseGroups, badges);
  if (density === "os") {
    return <OsSidebar groups={groups} backHref={backHref} currentHref={currentHref} workspace={workspace} />;
  }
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
              <p className="px-3 pt-1.5 pb-0.5 text-[11px] font-semibold tracking-[0.8px] text-tm-muted uppercase">{group.label}</p>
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
 * density="os" renders the compact control-panel shell (ADR-0033).
 */
export function DashLayout({
  header,
  sidebar,
  children,
  density = "comfortable",
}: {
  header?: ReactNode;
  sidebar: ReactNode;
  children: ReactNode;
  density?: DashDensity;
}) {
  const os = density === "os";
  return (
    <div className={cn("flex h-full min-h-0 flex-col font-[family-name:var(--font-inter)] text-tm-ink md:flex-row", os ? "tm-os bg-tm-os-canvas" : "bg-tm-canvas")}>
      <a href="#main" className={cn("sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-40 focus:rounded-tm-control focus:bg-tm-surface focus:px-4 focus:py-3", focusRing)}>Skip to content</a>
      {sidebar}
      <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col", os ? "bg-tm-os-canvas" : "bg-tm-canvas")}>
        {header}
        <main id="main" tabIndex={-1} className={cn("min-h-0 flex-1 overflow-y-auto outline-none", os ? "tm-os-main" : "px-4 py-8 sm:px-8 sm:py-11 xl:px-14")}>
          <DashDensityProvider value={density}>{children}</DashDensityProvider>
        </main>
      </div>
    </div>
  );
}