import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ds/cn";
import { DashLayout, DashboardSidebar } from "./Sidebar";
import { PageHeader } from "./Page";

type DashboardPageProps = ComponentProps<typeof PageHeader> & {
  currentHref: string;
  children: ReactNode;
  width?: "full" | "digest" | "phone";
  beforeHeader?: ReactNode;
  contentClassName?: string;
};

export function DashboardPage({
  currentHref, children, width = "full", beforeHeader, contentClassName, ...header
}: DashboardPageProps) {
  return (
    <DashLayout sidebar={<DashboardSidebar currentHref={currentHref} />}>
      <div className={cn(
        "mx-auto",
        width === "phone" && "max-w-[390px]",
        width === "digest" && "max-w-[640px]",
        contentClassName,
      )}>
        {beforeHeader}
        <PageHeader {...header} />
        {children}
      </div>
    </DashLayout>
  );
}
