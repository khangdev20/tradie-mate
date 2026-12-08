"use client";

import { useState } from "react";
import { BarChart, DashCard, DashboardPage, Eyebrow, LeaderRow, Segmented } from "@tradiemate/ui";
import { useTraffic } from "../../../lib/queries/website";
import { trafficSeries } from "../../../lib/adapters/website";
import { EmptyState, ErrorState, LoadingState } from "../../../components/states";

const periods = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "This month" },
  { value: "12m", label: "12 months" },
] as const;

const SOURCE_LABELS: Record<string, string> = {
  google: "Google search", direct: "Typed your address", facebook: "Facebook", profile: "Your TradieMate profile",
};

export function TrafficReport() {
  const [range, setRange] = useState<(typeof periods)[number]["value"]>("30d");
  const traffic = useTraffic(range);
  const data = traffic.data;
  const series = trafficSeries(data?.series);
  const totalVisits = data?.current.visits ?? 0;
  const maxVisits = series.length ? Math.max(...series.map((p) => p.value)) : 0;
  const sources = data ? Object.entries(data.current.bySource).sort((a, b) => b[1] - a[1]) : [];

  return (
    <DashboardPage currentHref="/dashboard/traffic" title="Traffic" lead="Who visits your site and what they do. Counts only, no names."
      actions={<Segmented label="Traffic period" options={[...periods]} value={range} onChange={setRange} />}>
      {traffic.isLoading && <LoadingState label="Loading traffic" rows={3} />}
      {traffic.error && <ErrorState message={traffic.error.message} onRetry={() => traffic.refetch()} />}
      {data && (
        <>
          <div className="mt-6 grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_340px]">
            <DashCard>
              <div className="mb-3.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="text-[13px]! text-tm-muted">
                  <strong className="mr-3 text-[22px]! font-semibold tracking-[-0.3px] text-tm-ink">{totalVisits.toLocaleString("en-AU")}</strong>visits
                </h2>
                <p className="ml-auto text-[13px] text-tm-muted">One bar per day. Days are counted in UTC.</p>
              </div>
              {series.length ? (
                <>
                  <BarChart bars={series.map((p) => ({ value: p.value, label: p.label }))}
                    ariaLabel={`${totalVisits} visits over ${series.length} days. The busiest day had ${maxVisits} visits.`} />
                  {/* Text alternative to the chart (ADR-0042 §3.1). */}
                  <table className="sr-only">
                    <caption>Visits per day</caption>
                    <thead><tr><th scope="col">Day</th><th scope="col">Visits</th></tr></thead>
                    <tbody>
                      {series.map((p) => <tr key={p.label}><th scope="row">{p.label}</th><td>{p.value}</td></tr>)}
                    </tbody>
                  </table>
                </>
              ) : (
                <EmptyState title="No visits in this period yet." message="Counts appear after people visit your published site." />
              )}
            </DashCard>
            <div className="rounded-tm-os-card border border-tm-os-line bg-tm-surface px-6 pt-5 pb-[18px]">
              <Eyebrow className="border-b border-dashed border-tm-hairline-strong pb-2.5">WHAT VISITORS DID</Eyebrow>
              <div className="mt-2">
                <LeaderRow label="Visited" value={data.current.visits.toLocaleString("en-AU")} />
                <LeaderRow label="Tapped Call" value={data.current.calls.toLocaleString("en-AU")} />
                <LeaderRow label="Sent a booking request" value={data.current.requests.toLocaleString("en-AU")} />
                <LeaderRow label="Became a booking" value={data.current.bookings.toLocaleString("en-AU")} strong />
              </div>
              {/* "Paid online" stays removed: paidOnlineCents is never written (ADR-0042 §6). */}
            </div>
          </div>
          {sources.length ? (
            <section className="mt-7" aria-labelledby="traffic-sources">
              <h2 id="traffic-sources" className="mb-1.5 font-semibold">Where visitors come from</h2>
              <div className="max-w-md border-t border-tm-hairline">
                {sources.map(([key, count]) => (
                  <LeaderRow key={key} className="min-h-10 items-center! border-b border-tm-hairline py-0!"
                    label={SOURCE_LABELS[key] ?? key} value={<span className="text-tm-muted">{count.toLocaleString("en-AU")}</span>} />
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}
    </DashboardPage>
  );
}
