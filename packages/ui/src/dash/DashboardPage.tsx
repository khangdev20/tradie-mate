import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ds/cn";
import { PageHeader } from "./Page";

type DashboardPageProps = ComponentProps<typeof PageHeader> & {
  /** @deprecated Active nav uses the route pathname from the dashboard layout shell. */
  currentHref?: string;
  children: ReactNode;
  width?: "full" | "digest" | "phone";
  beforeHeader?: ReactNode;
  contentClassName?: string;
};

/** Page body for the dashboard shell (header + content). Sidebar lives in the route layout. */
export function DashboardPage({
  currentHref: _currentHref,
  children,
  width = "full",
  beforeHeader,
  contentClassName,
  ...header
}: DashboardPageProps) {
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
