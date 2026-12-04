'use client'

import { useState } from "react";
import { BarChart, DashCard, DashboardPage, Eyebrow, LeaderRow, SampleAction, Segmented } from "@tradiemate/ui";
import { useReports } from "../../../lib/queries/facade";
import { reportMetrics } from "../../../lib/adapters/wave23";
import { formatAUD, formatDay } from "../../../lib/format";
import { ErrorState, LoadingState } from "../../../components/states";
import { usePanelSession } from "../../panel-session";

const periods = [
  { value: "month", label: "This month" },
  { value: "quarter", label: "This quarter" },
  { value: "year", label: "This year" },
];

/** Revenue-style deltas: decrease is bad → danger. Words stay in the note. */
const NOTE_TONE = { positive: "text-tm-cta", warning: "text-tm-danger-text" } as const;

export default function ReportsPage() {
  const [period, setPeriod] = useState("quarter");
  const showMoney = usePanelSession().role === "owner";
  const reports = useReports(period);
  const data = reports.data;
  const weekly = data?.weeklyRevenueCents ?? [];
  const weekLabels = weekly.map((_, i) => (i % 3 === 0 ? `W${i + 1}` : ""));
  const metrics = data ? reportMetrics(data) : [];
  const byProfile = data?.byProfile ?? [];
  const maxPerson = byProfile.reduce((m, p) => Math.max(m, p.revenueCents), 0);
  const bas = data?.bas ?? null;
  return (
    <DashboardPage currentHref="/dashboard/reports" title="Reports" lead="How the business is doing, and what your accountant will ask for."
      actions={<><Segmented label="Report period" options={periods} value={period} onChange={setPeriod} /><SampleAction variant="secondary" size="sm">Export</SampleAction></>}>
      {reports.isLoading && <LoadingState label="Loading reports" rows={2} />}
      {reports.error && <ErrorState message={reports.error.message} onRetry={() => reports.refetch()} />}
      {data && (
        <>
          <dl className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {metrics.map(({ label, value, note, noteTone }) => (
              <DashCard key={label}>
                <dt className="text-[13px] text-tm-muted">{label}</dt>
                <dd className="mt-1 text-[20px] font-semibold tracking-[-0.2px] tabular-nums">{value}</dd>
                {note ? (
                  <p className={`mt-0.5 text-[13px] ${noteTone ? NOTE_TONE[noteTone] : "text-tm-muted"}`}>{note}</p>
                ) : null}
              </DashCard>
            ))}
          </dl>
          <div className="mt-5 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
            <DashCard as="section">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-semibold">Revenue each week</h2>
                {/* Core weekly revenue is ex GST (paid invoice subtotals), ADR-0042 D5. */}
                <p className="text-[13px] text-tm-muted">Ex GST</p>
              </div>
              <div className="mt-3">
                <BarChart bars={weekly.map((value, index) => ({ value: value / 100, label: weekLabels[index] ?? "" }))} unit="dollars" highlightLast
                  ariaLabel={`Weekly revenue across ${weekly.length} weeks.`} />
              </div>
            </DashCard>
            <div className="flex flex-col gap-5">
              {showMoney ? (
                <section aria-labelledby="by-person">
                  <h2 id="by-person" className="font-semibold">By person</h2>
                  {byProfile.length ? (
                    <div className="mt-2">
                      {byProfile.map((p, i) => {
                        const name = p.name ?? "No one assigned";
                        const width = maxPerson ? Math.round((p.revenueCents / maxPerson) * 100) : 0;
                        return (
                          <div className="border-b border-tm-hairline py-2" key={p.profileId ?? `none-${i}`}>
                            <div className="flex justify-between gap-2 text-[13px]">
                              <span>{name}</span>
                              <span className="font-medium tabular-nums">{formatAUD(p.revenueCents)}</span>
                            </div>
                            <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-[3px] bg-tm-os-photo">
                              <span className="block h-full rounded-[3px] bg-tm-cta" style={{ width: `${width}%` }} />
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="mt-2 text-[13px] text-tm-muted">No revenue to split yet.</p>
                  )}
                </section>
              ) : null}
              <div className="rounded-tm-os-card border border-tm-os-line bg-tm-surface px-[22px] pt-[18px] pb-4">
                <Eyebrow className="border-b border-dashed border-tm-hairline-strong pb-2.5">FOR YOUR BAS</Eyebrow>
                {bas ? (
                  <>
                    {/* Always the current BAS quarter, whatever period is selected (ADR-0042 B2, decision 3). */}
                    <p className="mt-1.5 text-[12px] text-tm-muted">
                      Quarter to date: {formatDay(`${bas.from}T00:00:00Z`)} – {formatDay(`${bas.to}T00:00:00Z`)}
                    </p>
                    <div className="mt-1.5">
                      <LeaderRow className="py-[5px]!" label="Sales, inc GST" value={formatAUD(bas.salesInclGstCents)} />
                      <LeaderRow className="py-[5px]!" label="GST collected" value={formatAUD(bas.gstCollectedCents)} />
                      <LeaderRow className="py-[5px]!" label="GST on expenses" value={formatAUD(bas.gstOnExpensesCents)} />
                      {/* basGstToPayCents is signed; negative is a refund (ADR-0042 B2). */}
                      <LeaderRow
                        className="py-[5px]!"
                        label={bas.basGstToPayCents < 0 ? "GST refund so far" : "GST to pay so far"}
                        value={formatAUD(Math.abs(bas.basGstToPayCents))}
                        strong
                      />
                    </div>
                  </>
                ) : (
                  <p className="mt-2 text-[13px] text-tm-muted">Not registered for GST, so there is no BAS figure to show.</p>
                )}
                {data.exclusions.length ? (
                  <p className="mt-2 text-[12px] text-tm-muted">Excludes: {data.exclusions.join(", ")}.</p>
                ) : null}
                <p className="mt-2 text-[12px] text-tm-muted">A guide only, not tax advice. Quarterly BAS; monthly lodgers are not covered.</p>
              </div>
            </div>
          </div>
        </>
      )}
    </DashboardPage>
  );
}
