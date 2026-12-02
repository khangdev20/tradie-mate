import { BarChart, DashCard, DashboardPage, Eyebrow, LeaderRow, SampleAction, Segmented } from "@tradiemate/ui";
import { reportMetrics, revenueByPerson, weeklyRevenue } from "../_data/reports";

export const metadata = { title: "Reports" };

const periods = ["This month", "This quarter", "This year"].map((label) => ({ value: label, label }));
const weekLabels = weeklyRevenue.map((_, index) => (index % 3 === 0 ? `W${index + 1}` : ""));
const NOTE_TONE = { up: "text-tm-cta", down: "text-tm-danger-text" } as const;

export default function ReportsPage() {
  return (
    <DashboardPage currentHref="/dashboard/reports" title="Reports" lead="How the business is doing, and what your accountant will ask for."
      actions={<><Segmented label="Sample report period" options={periods} value="This quarter" /><SampleAction variant="secondary" size="sm">Export</SampleAction></>}>
      <dl className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {reportMetrics.map(({ label, value, note, noteTone }) => (
          <DashCard key={label}>
            <dt className="text-[13px] text-tm-muted">{label}</dt>
            <dd className="mt-1 text-[20px] font-semibold tracking-[-0.2px] tabular-nums">{value}</dd>
            <dd className={`mt-0.5 text-[13px] ${noteTone ? NOTE_TONE[noteTone] : "text-tm-muted"}`}>{note}</dd>
          </DashCard>
        ))}
      </dl>
      <div className="mt-5 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <DashCard as="section">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Revenue each week</h2>
            <p className="text-[13px] text-tm-muted">Last 13 weeks, GST included</p>
          </div>
          <div className="mt-3">
            <BarChart bars={weeklyRevenue.map((value, index) => ({ value, label: weekLabels[index] ?? "" }))} ceiling={4000} unit="dollars" highlightLast
              ariaLabel="Weekly revenue across the last 13 weeks, starting at $1,820 and ending at $3,210. The highest week was $3,340." />
          </div>
        </DashCard>
        <div className="flex flex-col gap-5">
          <section>
            <h2 className="font-semibold">By person</h2>
            <div className="mt-2">
              {revenueByPerson.map(([name, value]) => (
                <div className="border-b border-tm-hairline py-2" key={name}>
                  <div className="flex justify-between gap-2 text-[13px]">
                    <span>{name}</span>
                    <span className="font-medium tabular-nums">${value.toLocaleString("en-AU")}</span>
                  </div>
                  <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-[3px] bg-tm-os-photo">
                    <span className="block h-full rounded-[3px] bg-tm-cta" style={{ width: `${Math.round(value / 35050 * 100)}%` }} />
                  </span>
                </div>
              ))}
            </div>
          </section>
          <div className="rounded-tm-os-card border border-tm-os-line bg-tm-surface px-[22px] pt-[18px] pb-4">
            <Eyebrow className="border-b border-dashed border-tm-hairline-strong pb-2.5">FOR YOUR BAS · OCT TO DEC</Eyebrow>
            <div className="mt-1.5">
              <LeaderRow className="py-[5px]!" label="Sales, GST included" value="$35,050.00" />
              <LeaderRow className="py-[5px]!" label="GST collected" value="$3,186.36" />
              <LeaderRow className="py-[5px]!" label="GST on expenses" value="$412.00" />
              <LeaderRow className="pt-2! text-[15px]!" label="GST to pay so far" value="$2,774.36" strong />
            </div>
          </div>
        </div>
      </div>
    </DashboardPage>
  );
}