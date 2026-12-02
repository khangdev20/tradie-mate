"use client";

// Full-width dashboard shell header (ADR 2026-11-30-business-panel-shell-header-account).
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn, focusRing } from "../ds/cn";
import { Icon } from "../ds/Icon";

export interface ShellAccount {
  name: string;
  initials: string;
  /** e.g. "Owner · 3 people" */
  meta: string;
}

export interface ShellAccountOption {
  name: string;
  initials: string;
  href: string;
}

interface AccountMenuProps {
  account: ShellAccount;
  settingsHref: string;
  options?: ShellAccountOption[];
  onSignOut?: () => void;
  signingOut?: boolean;
  /** Align the menu under the right edge (header) or stretch full width (legacy). */
  align?: "start" | "end";
  className?: string;
}

export function AccountMenu({
  account,
  settingsHref,
  options = [],
  onSignOut,
  signingOut = false,
  align = "end",
  className,
}: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const menuItems = Array.from(
      popRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    menuItems[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        btnRef.current?.focus();
        return;
      }
      const index = menuItems.indexOf(document.activeElement as HTMLElement);
      if (e.key === "Tab") {
        e.preventDefault();
        menuItems[(index + (e.shiftKey ? -1 : 1) + menuItems.length) % menuItems.length]?.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
        e.preventDefault();
        const next = e.key === "Home" ? 0 : e.key === "End" ? menuItems.length - 1
          : (index + (e.key === "ArrowUp" ? -1 : 1) + menuItems.length) % menuItems.length;
        menuItems[next]?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (!popRef.current || !btnRef.current) return;
      const t = e.target as Node;
      if (!popRef.current.contains(t) && !btnRef.current.contains(t)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  return (
    <div className={cn("relative", className)}>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "flex min-h-10 items-center gap-2 rounded-[10px] border border-tm-hairline bg-tm-surface px-2.5 text-left",
          focusRing,
        )}
      >
        <span
          aria-hidden
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-[6px] bg-tm-workspace text-[10px] font-semibold text-white"
        >
          {account.initials}
        </span>
        <span className="min-w-0">
          <span className="block max-w-[160px] truncate text-[13px] font-medium leading-tight sm:max-w-[220px]">
            {account.name}
          </span>
          <span className="block text-[11px] leading-tight text-tm-muted">{account.meta}</span>
        </span>
        <Icon name="chevronUpDown" size={16} className="text-tm-subtle" aria-hidden />
      </button>

      {open ? (
        <div
          ref={popRef}
          id={menuId}
          role="menu"
          aria-label="Team and account"
          className={cn(
            "absolute top-[calc(100%+6px)] z-30 min-w-[220px] overflow-hidden rounded-[12px] border border-tm-hairline bg-tm-surface p-1 shadow-none",
            align === "end" ? "right-0" : "left-0 right-0",
          )}
        >
          {options.map((option) => (
            <Link
              key={option.href}
              href={option.href}
              role="menuitem"
              tabIndex={-1}
              className={cn("flex min-h-10 items-center gap-2 rounded-lg px-2.5 text-[13px] hover:bg-tm-fill", focusRing)}
              onClick={() => setOpen(false)}
            >
              <span
                aria-hidden
                className="inline-flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-tm-workspace text-[9px] font-semibold text-white"
              >
                {option.initials}
              </span>
              {option.name}
            </Link>
          ))}
          <Link
            href={settingsHref}
            role="menuitem"
            tabIndex={-1}
            className={cn("flex min-h-10 items-center gap-2 rounded-lg px-2.5 text-[13px] text-tm-muted hover:bg-tm-fill", focusRing)}
            onClick={() => setOpen(false)}
          >
            <Icon name="settings" size={16} aria-hidden />
            Business settings
          </Link>
          {onSignOut ? (
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              disabled={signingOut}
              className={cn(
                "flex min-h-10 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] text-tm-danger-text hover:bg-tm-fill disabled:opacity-55",
                focusRing,
              )}
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
            >
              <Icon name="logOut" size={16} aria-hidden />
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

interface DashboardShellHeaderProps {
  account: ShellAccount;
  settingsHref?: string;
  options?: ShellAccountOption[];
  onSignOut?: () => void;
  signingOut?: boolean;
  notice?: ReactNode;
  leading?: ReactNode;
  /** OS shell (ADR-0033): no account bar — the sidebar org row links to
   *  Settings and sign-out lives there. Only the notice strip remains. */
  density?: "comfortable" | "os";
}

/** Full-width shell chrome: optional leading slot + team/account menu. Not a page title. */
export function DashboardShellHeader({
  account,
  settingsHref = "/dashboard/settings",
  options,
  onSignOut,
  signingOut,
  notice,
  leading,
  density = "comfortable",
}: DashboardShellHeaderProps) {
  if (density === "os") {
    return notice ? (
      <p role="alert" className="shrink-0 border-b border-tm-os-line bg-tm-warn-tint px-5 py-2 text-[13px] text-tm-warn-text">
        {notice}
      </p>
    ) : null;
  }
  return (
    <header className="shrink-0 border-b border-tm-hairline-strong bg-tm-surface">
      <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-1.5 sm:px-6">
        <div className="min-w-0">{leading}</div>
        <AccountMenu
          account={account}
          settingsHref={settingsHref}
          options={options}
          onSignOut={onSignOut}
          signingOut={signingOut}
          align="end"
        />
      </div>
      {notice ? (
        <p role="alert" className="border-t border-tm-hairline bg-tm-warn-tint px-4 py-2 text-tm-small text-tm-warn-text sm:px-6">
          {notice}
        </p>
      ) : null}
    </header>
  );
}
