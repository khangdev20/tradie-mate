"use client";

// Deprecated sidebar control — shell identity lives in DashboardShellHeader / AccountMenu.
import { AccountMenu, type ShellAccountOption } from "./DashboardShellHeader";

interface WorkspaceSwitcherProps {
  name: string;
  initials: string;
  meta: string;
  href: string;
  options?: ShellAccountOption[];
}

/** @deprecated Use AccountMenu in the shell header. */
export function WorkspaceSwitcher({ name, initials, meta, href, options = [] }: WorkspaceSwitcherProps) {
  return (
    <AccountMenu
      account={{ name, initials, meta }}
      settingsHref={href}
      options={options}
      align="start"
      className="mt-4 w-full [&_button]:w-full"
    />
  );
}
