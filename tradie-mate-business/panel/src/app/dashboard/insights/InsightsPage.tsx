import type { ReactNode } from "react";
import Link from "next/link";
import { DashboardPage, Segmented, cn, focusRing } from "@tradiemate/ui";
import { SampleDataTag } from "../../../components/states";

const sections = [
  { href: "/dashboard/insights", label: "Money" },
  { href: "/dashboard/insights/leads", label: "Where work comes from" },
  { href: "/dashboard/insights/crew", label: "Crew" },
  { href: "/dashboard/insights/repeat", label: "Repeat work" },
] as const;
const periods = ["This month", "Last 90 days", "This year"].map((label) => ({ label, value: label }));

export function InsightsPage({ currentHref, children }: { currentHref: (typeof sections)[number]["href"]; children: ReactNode }) {
  return (
    <DashboardPage currentHref={currentHref} title="Insights" lead="What is making you money, what is costing you, and what to do about it."
      actions={<><SampleDataTag /><Segmented label="Sample insights period" options={periods} value="Last 90 days" /></>}>
      <nav aria-label="Insights sections" className="tm-tabs mt-[22px] flex-wrap">
        {sections.map(({ href, label }) => (
          <Link key={href} href={href} aria-current={href === currentHref ? "page" : undefined}
            className={cn("inline-flex min-h-9 items-center border-b-2 px-4 text-[14px]", href === currentHref ? "border-tm-ink font-semibold text-tm-ink" : "border-transparent text-tm-muted hover:text-tm-ink", focusRing)}>{label}</Link>
        ))}
      </nav>
      <div className="mt-5">{children}</div>
    </DashboardPage>
  );
}
