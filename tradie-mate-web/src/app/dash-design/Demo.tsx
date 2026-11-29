"use client";

import { useState } from "react";
import { Button } from "@/components/ds";
import {
  BarChart,
  DashCard,
  DashInput,
  DashSwitch,
  DashTextarea,
  DataRow,
  DataTable,
  DetailPanel,
  Eyebrow,
  FilterChipCount,
  LeaderRow,
  SearchInput,
  Segmented,
  TornPanel,
  type Column,
} from "@/components/dash";

type Period = "7" | "30" | "365";

const SERIES: Record<Period, { bars: { label: string; value: number }[]; total: string }> = {
  "7": { bars: [["Sat", 11], ["Sun", 9], ["Mon", 18], ["Tue", 22], ["Wed", 16], ["Thu", 19], ["Fri", 14]].map(([label, value]) => ({ label: label as string, value: value as number })), total: "109" },
  "30": { bars: [9, 12, 8, 14, 10, 7, 6, 15, 18, 13, 16, 12, 9, 11, 17, 20, 14, 12, 10, 16, 19, 15, 13, 18, 21, 17, 11, 14, 16, 22].map((value, i) => ({ label: [0, 4, 9, 14, 19, 24, 29].includes(i) ? String(i + 1) : "", value })), total: "412" },
  "365": { bars: [["Dec", 180], ["Jan", 210], ["Feb", 260], ["Mar", 240], ["Apr", 300], ["May", 320], ["Jun", 290], ["Jul", 340], ["Aug", 360], ["Sep", 380], ["Oct", 350], ["Nov", 412]].map(([label, value]) => ({ label: label as string, value: value as number })), total: "3,642" },
};

const CUSTOMERS = [
  { n: "Sarah Kowalski", s: "Paddington", src: "Website", j: 3, sp: "$1,240", last: "Today" },
  { n: "Tom Ridley", s: "Bardon", src: "Website", j: 1, sp: "-", last: "Quote sent" },
  { n: "Priya Nair", s: "Milton", src: "Website", j: 2, sp: "$540", last: "Mon", owing: true },
  { n: "Milton Court BC", s: "Milton", src: "Referral", j: 14, sp: "$8,420", last: "Fri" },
];

const COLS: Column[] = [
  { header: "Customer" },
  { header: "Source", width: 110 },
  { header: "Jobs", numeric: true, width: 60 },
  { header: "Spent", numeric: true, width: 90 },
  { header: "Last job", width: 96 },
];

export function Demo() {
  const [period, setPeriod] = useState<Period>("30");
  const [filter, setFilter] = useState("All");
  const [sel, setSel] = useState(0);
  const [emails, setEmails] = useState(true);
  const s = SERIES[period];
  const c = CUSTOMERS[sel]!;

  return (
    <div className="flex flex-col gap-12">
      {/* Traffic: segmented + chart + torn receipt */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-tm-h3">Traffic</h2>
          <Segmented
            label="Period"
            className="w-[300px]"
            value={period}
            onChange={setPeriod}
            options={[
              { value: "7", label: "7 days" },
              { value: "30", label: "This month" },
              { value: "365", label: "12 months" },
            ]}
          />
        </div>
        <div className="flex flex-wrap items-start gap-7">
          <DashCard className="min-w-[320px] flex-1">
            <div className="mb-3.5 flex items-baseline gap-3">
              <span className="text-[32px] font-semibold tracking-[-0.8px] tabular-nums">{s.total}</span>
              <span className="text-tm-small text-tm-muted">visits</span>
            </div>
            <BarChart bars={s.bars} ariaLabel={`Visits over the period: ${s.total} total`} />
          </DashCard>
          <TornPanel className="w-[300px] max-w-full">
            <Eyebrow>What visitors did</Eyebrow>
            <div className="mt-2">
              <LeaderRow label="Visited" value={s.total} />
              <LeaderRow label="Tapped Call" value="63" />
              <LeaderRow label="Sent a request" value="9" />
              <LeaderRow label="Paid online" value="$1,840.00" strong />
            </div>
          </TornPanel>
        </div>
      </section>

      {/* Customers: search + filter chips + table + detail */}
      <section className="flex flex-col gap-4">
        <h2 className="text-tm-h3">Customers</h2>
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput label="Search customers" placeholder="Search name, suburb or phone" />
          {["All", "From website", "Repeat", "Owing"].map((k) => (
            <FilterChipCount
              key={k}
              count={k === "All" ? 4 : k === "Owing" ? 1 : k === "Repeat" ? 1 : 3}
              selected={filter === k}
              onSelect={() => setFilter(k)}
            >
              {k}
            </FilterChipCount>
          ))}
        </div>
        <div className="flex flex-wrap items-start gap-7">
          <div className="min-w-[420px] flex-1">
            <DataTable columns={COLS} label="Customers">
              {CUSTOMERS.map((cust, i) => (
                <DataRow
                  key={cust.n}
                  columns={COLS}
                  selected={sel === i}
                  onSelect={() => setSel(i)}
                  cells={[
                    <span key="n" className="flex items-center gap-3">
                      <span aria-hidden className="inline-flex size-9 items-center justify-center rounded-full bg-tm-fill-soft text-[13px] font-semibold">
                        {cust.n.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-medium">{cust.n}</span>
                        <span className="block text-[13px] text-tm-muted">
                          {cust.s}
                          {cust.owing ? <span className="font-medium text-tm-warn-text"> · Owing</span> : null}
                        </span>
                      </span>
                    </span>,
                    <span key="src" className="text-tm-muted">{cust.src}</span>,
                    cust.j,
                    cust.sp,
                    <span key="last" className="text-tm-muted">{cust.last}</span>,
                  ]}
                />
              ))}
            </DataTable>
          </div>
          <DetailPanel>
            <DashCard>
              <div className="flex items-center gap-3.5">
                <span aria-hidden className="inline-flex size-[52px] items-center justify-center rounded-full bg-tm-surface text-[17px] font-semibold">
                  {c.n.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                </span>
                <div>
                  <p className="text-[20px] font-semibold tracking-[-0.4px]">{c.n}</p>
                  <p className="text-[14px] text-tm-muted">{c.s} · {c.src}</p>
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <Button size="sm" className="flex-1">New job</Button>
                <Button size="sm" variant="secondary" className="flex-1">Send text</Button>
              </div>
            </DashCard>
          </DetailPanel>
        </div>
      </section>

      {/* Settings: fields + switch */}
      <section className="flex flex-col gap-4">
        <h2 className="text-tm-h3">Settings</h2>
        <DashCard tone="surface" className="max-w-[520px] gap-4 border border-tm-hairline">
          <DashInput label="Business name" defaultValue="Dave's Plumbing" />
          <DashTextarea label="About" placeholder="A line or two about your trade…" />
          <div className="flex items-center justify-between">
            <span className="text-tm-small">Email me new enquiries</span>
            <DashSwitch label="Email me new enquiries" checked={emails} onChange={setEmails} />
          </div>
        </DashCard>
      </section>
    </div>
  );
}
