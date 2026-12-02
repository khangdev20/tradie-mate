"use client";

import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ds/cn";
import { StatusDot } from "../ds/Status";
import { PageHeader } from "./Page";
import { useDashDensity } from "./density";

type DashboardPageProps = ComponentProps<typeof PageHeader> & {
  /** @deprecated Active nav uses the route pathname from the dashboard layout shell. */
  currentHref?: string;
  children: ReactNode;
  width?: "full" | "digest" | "phone";
  beforeHeader?: ReactNode;
  contentClassName?: string;
};

/** Page body for the dashboard shell. In the OS shell (ADR-0033) the title
 *  and actions render in the 52px toolbar; comfortable keeps the big header.
 *  Sidebar lives in the route layout. */
export function DashboardPage({
  currentHref: _currentHref,
  children,
  width = "full",
  beforeHeader,
  contentClassName,
  ...header
}: DashboardPageProps) {
  const density = useDashDensity();
  if (density === "os" && width === "full") {
    const { title, lead, status, actions, leading, belowLead, leadClassName } = header;
    return (
      <div className="tm-page">
        <header className="tm-toolbar sticky top-0 z-20 flex min-h-[52px] flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-tm-os-line bg-tm-surface px-5 py-2">
          {leading}
          <h1 className="tm-page-title min-w-0 flex-1 truncate text-[15px] font-semibold leading-5">{title}</h1>
          {status ? (
            <p className="tm-page-status inline-flex shrink-0 items-center gap-1.5 text-[12px] text-tm-os-muted">
              <StatusDot tone={status.tone} className="size-1.5" />
              {status.label}
            </p>
          ) : null}
          {actions ? <div className="tm-page-actions flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
        </header>
        <div className={cn("tm-page-body px-6 py-5", contentClassName)}>
          {beforeHeader}
          {lead ? <p className={cn("tm-page-lead mb-3.5 max-w-[760px] text-[13px] leading-[19px] text-tm-os-muted", leadClassName)}>{lead}</p> : null}
          {belowLead}
          {children}
        </div>
      </div>
    );
  }
  return (
    <div
      className={cn(
        "mx-auto",
        width === "phone" && "max-w-[390px]",
        width === "digest" && "max-w-[640px]",
        contentClassName,
      )}
    >
      {beforeHeader}
      <PageHeader {...header} />
      {children}
    </div>
  );
}