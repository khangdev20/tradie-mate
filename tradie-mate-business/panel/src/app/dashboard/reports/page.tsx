'use client'

import { useState } from "react";
import { BarChart, DashCard, DashboardPage, Eyebrow, LeaderRow, SampleAction, Segmented } from "@tradiemate/ui";
import { useReports } from "../../../lib/queries/facade";
import { reportMetrics } from "../../../lib/adapters/wave23";
import { formatAUD } from "../../../lib/format";
import { ErrorState, LoadingState } from "../../../components/states";

const periods = [
  { value: "month", label: "This month" },
  { value: "quarter", label: "This quarter" },
  { value: "year", label: "This year" },
];

export default function ReportsPage() {
  const [period, setPeriod] = useState("quarter");
  const reports = useReports(period);
  const data = reports.data;
  const weekly = data?.weeklyRevenueCents ?? [];
  const weekLabels = weekly.map((_, i) => (i % 3 === 0 ? `W${i + 1}` : ""));
  return (
    <DashboardPage currentHref="/dashboard/reports" title="Reports" lead="How the business is doing, and what your accountant will ask for."
      actions={<><Segmented label="Report period" options={periods} value={period} onChange={setPeriod} /><SampleAction variant="secondary" size="sm">Export</SampleAction></>}>
      {reports.isLoading && <LoadingState label="Loading reports" rows={2} />}
      {reports.error && <ErrorState message={reports.error.message} onRetry={() => reports.refetch()} />}
      {data && (
        <>
          <dl className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {reportMetrics(data).map(({ label, value }) => (
              <DashCard key={label}>
                <dt className="text-[13px] text-tm-muted">{label}</dt>
                <dd className="mt-1 text-[20px] font-semibold tracking-[-0.2px] tabular-nums">{value}</dd>
              </DashCard>
            ))}
          </dl>
          <div className="mt-5 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
            <DashCard as="section">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-semibold">Revenue each week</h2>
                {/* Core revenue is ex GST (paid invoice subtotals), ADR-0042 D5. */}
                <p className="text-[13px] text-tm-muted">Ex GST</p>
              </div>
              <div className="mt-3">
                <BarChart bars={weekly.map((value, index) => ({ value: value / 100, label: weekLabels[index] ?? "" }))} unit="dollars" highlightLast
                  ariaLabel={`Weekly revenue across ${weekly.length} weeks.`} />
              </div>
            </DashCard>
            <div className="flex flex-col gap-5">
              <div className="rounded-tm-os-card border border-tm-os-line bg-tm-surface px-[22px] pt-[18px] pb-4">
                <Eyebrow className="border-b border-dashed border-tm-hairline-strong pb-2.5">FOR YOUR BAS</Eyebrow>
                <div className="mt-1.5">
                  <LeaderRow className="py-[5px]!" label="Sales, ex GST" value={formatAUD(data.revenueCents)} />
                  <LeaderRow className="py-[5px]!" label="GST collected" value={formatAUD(data.basGstCollectedCents)} />
                  <LeaderRow className="py-[5px]!" label="GST on expenses" value={formatAUD(data.basGstOnExpensesCents)} />
                </div>
                {data.exclusions.length ? (
                  <p className="mt-2 text-[12px] text-tm-muted">Excludes: {data.exclusions.join(", ")}.</p>
                ) : null}
              </div>
            </div>
          </div>
        </>
      )}
    </DashboardPage>
  );
}