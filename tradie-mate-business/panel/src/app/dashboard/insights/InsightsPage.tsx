import type { ReactNode } from "react";
import Link from "next/link";
import { DashboardPage, Segmented, cn, focusRing } from "@tradiemate/ui";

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
      actions={<Segmented label="Sample insights period" options={periods} value="Last 90 days" />}>
      <nav aria-label="Insights sections" className="mt-5 flex flex-wrap gap-x-6 border-b border-tm-hairline">
        {sections.map(({ href, label }) => (
          <Link key={href} href={href} aria-current={href === currentHref ? "page" : undefined}
            className={cn("inline-flex min-h-11 items-center border-b-2 px-0.5 text-tm-small", href === currentHref ? "border-tm-cta font-semibold text-tm-cta" : "border-transparent text-tm-muted hover:text-tm-ink", focusRing)}>{label}</Link>
        ))}
      </nav>
      <div className="mt-5">{children}</div>
    </DashboardPage>
  );
}
