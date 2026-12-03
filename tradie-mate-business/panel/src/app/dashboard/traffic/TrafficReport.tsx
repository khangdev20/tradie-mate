"use client";

import { useState } from "react";
import { BarChart, DashCard, DashboardPage, Eyebrow, LeaderRow, Segmented } from "@tradiemate/ui";
import { traffic } from "../_data/traffic";
import { SampleDataTag } from "../../../components/states";

const periods = [{ value: "7", label: "7 days" }, { value: "30", label: "This month" }, { value: "365", label: "12 months" }] as const;
const summaries = [
  { title: "Where visitors come from", rows: [["Google search", "58%"], ["Typed your address", "21%"], ["Facebook", "12%"], ["Your TradieMate profile", "9%"]] },
  { title: "Pages they look at", rows: [["Home", "380"], ["Price list", "152"], ["Book a job", "74"], ["Pay an invoice", "31"]] },
  { title: "What they use", rows: [["Phone", "78%"], ["Computer", "20%"], ["Tablet", "2%"]] },
];

export function TrafficReport() {
  const [period, setPeriod] = useState<keyof typeof traffic>("30");
  const sample = traffic[period];
  const total = sample.total.toLocaleString("en-AU");
  return (
    <DashboardPage currentHref="/dashboard/traffic" title="Traffic" lead="Who visits your site and what they do. Counts only, no names."
      actions={<div className="flex flex-wrap items-center gap-2"><SampleDataTag /><Segmented label="Traffic period" options={[...periods]} value={period} onChange={setPeriod} /></div>}>
      <div className="mt-6 grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_340px]">
        <DashCard>
          <div className="mb-3.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-[13px]! text-tm-muted"><strong className="mr-3 text-[22px]! font-semibold tracking-[-0.3px] text-tm-ink">{total}</strong>visits</h2>
            <p className="ml-auto text-[13px] font-medium text-tm-cta">{sample.change} on the period before</p>
          </div>
          <BarChart bars={sample.visits.map((value, index) => ({ value, label: sample.labels[index] ?? "" }))}
            ariaLabel={`${total} visits, ${sample.change} on the period before. The highest bar is ${Math.max(...sample.visits)} visits.`} />
        </DashCard>
        <div className="rounded-tm-os-card border border-tm-os-line bg-tm-surface px-6 pt-5 pb-[18px]">
          <Eyebrow className="border-b border-dashed border-tm-hairline-strong pb-2.5">WHAT VISITORS DID</Eyebrow>
          <div className="mt-2">
            <LeaderRow label="Visited" value={total} /><LeaderRow label="Tapped Call" value={sample.calls} /><LeaderRow label="Sent a booking request" value={sample.requests} />
            <LeaderRow label="Became a job" value={sample.jobs} /><LeaderRow label="Paid online" value={sample.paid} strong />
          </div>
        </div>
      </div>
      <div className="mt-7 grid gap-7 lg:grid-cols-3">
        {summaries.map(({ title, rows }) => (
          <section key={title}>
            <h2 className="mb-1.5 font-semibold">{title}</h2>
            <div className="border-t border-tm-hairline">
              {rows.map(([label, value]) => (
                <LeaderRow key={label} className="min-h-10 items-center! border-b border-tm-hairline py-0!" label={label} value={<span className="text-tm-muted">{value}</span>} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </DashboardPage>
  );
}