import { BarChart, CardHeading, DashCard, DashboardPage, Eyebrow, LeaderRow, Meter, MetricCards, SampleAction, Segmented, TornPanel } from "@tradiemate/ui";

export const metadata = { title: "Reports" };

const weekly = [1820, 2140, 2380, 2210, 2650, 2890, 2540, 3010, 2780, 3120, 3340, 2960, 3210];
const weeks = ["1 Oct", "", "", "", "29 Oct", "", "", "", "26 Nov", "", "", "", "24 Dec"];
const periods = ["This month", "This quarter", "This year"].map((label) => ({ value: label, label }));
const revenueByPerson = [["Dave Mitchell", 20010], ["Minh Tran", 12480], ["Jess Rowe (quotes won)", 2560]] as const;

export default function ReportsPage() {
  return (
    <DashboardPage currentHref="/dashboard/reports" title="Reports" lead="How the business is doing, and what your accountant will ask for."
      actions={<><Segmented label="Sample report period" options={periods} value="This quarter" /><SampleAction icon="share" variant="outline" size="sm">Export</SampleAction></>}>
      <div className="mt-6">
        <MetricCards items={[
          { label: "Revenue", value: "$35,050", note: "+14% on last quarter" },
          { label: "Jobs done", value: "118", note: "+9 on last quarter" },
          { label: "Average job", value: "$295", note: "+$12" },
          { label: "Repeat customers", value: "41%", note: "-3 points" },
        ]} />
      </div>
      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(315px,380px)]">
        <DashCard as="section">
          <CardHeading lead="Last 13 weeks, GST included" className="mb-6">Revenue each week</CardHeading>
          <BarChart bars={weekly.map((value, index) => ({ value, label: weeks[index] ?? "" }))} ceiling={4000} unit="dollars"
            ariaLabel="Weekly revenue across the last 13 weeks, starting at $1,820 and ending at $3,210. The highest week was $3,340." />
        </DashCard>
        <div className="space-y-5">
          <section>
            <CardHeading>By person</CardHeading>
            {revenueByPerson.map(([name, value]) => <div className="border-b border-tm-hairline py-1.5" key={name}><LeaderRow label={name} value={`$${value.toLocaleString("en-AU")}`} /><Meter value={value} max={35050} /></div>)}
          </section>
          <TornPanel>
            <Eyebrow className="border-b border-dashed border-tm-hairline-strong pb-2">FOR YOUR BAS · OCT TO DEC</Eyebrow>
            <div className="pt-2"><LeaderRow label="Sales, GST included" value="$35,050.00" /><LeaderRow label="GST collected" value="$3,186.36" /><LeaderRow label="GST on expenses" value="$412.00" /><LeaderRow label="GST to pay so far" value="$2,774.36" strong /></div>
          </TornPanel>
        </div>
      </div>
    </DashboardPage>
  );
}
