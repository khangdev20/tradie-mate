import {
  CardHeading,
  CashFlowChart,
  DashCard,
  DashboardNote,
  DashboardTable,
  Meter,
  StackedBar,
  TextLink,
  type Column,
  Pill,
} from "@tradiemate/ui";
import { InsightsPage } from "./InsightsPage";
import { editorHref } from "../_links";

export const metadata = { title: "Money insights" };

const columns: Column[] = [
  { header: "Job type" }, { header: "Jobs", numeric: true }, { header: "Avg", numeric: true },
  { header: "Margin", width: 96 }, { header: "Quoted / real", numeric: true },
];
const jobs = [
  ["Hot water", 8, "$1,420", 41, "2.5h / 2.6h"], ["Gas fitting", 5, "$680", 38, "2h / 2.2h"],
  ["Bathroom", 1, "$6,200", 33, "32h / 36h"], ["Taps, toilets", 28, "$240", 29, "1h / 1.2h"],
  ["Blocked drains", 22, "$260", 18, "1h / 1.6h"],
] as const;
const cashFlow = [
  { label: "This wk", incoming: 3420, outgoing: 640 }, { label: "8 Dec", incoming: 2980, outgoing: 1210 },
  { label: "15 Dec", incoming: 2140, outgoing: 380 }, { label: "22 Dec", incoming: 1320, outgoing: 180 },
];

export default function InsightsMoneyPage() {
  return (
    <InsightsPage currentHref="/dashboard/insights">
      <div className="grid gap-4 xl:grid-cols-[1.23fr_1fr]">
        <DashCard as="section" tone="outline" className="bg-tm-surface!">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardHeading>Profit, last 90 days</CardHeading><Pill tone="soft" className="bg-tm-cta-tint! text-tm-cta-tint-text!">Margin 37%</Pill>
          </div>
          <p className="mb-4 mt-2 flex flex-wrap items-baseline gap-x-3 text-tm-muted"><strong className="text-[44px] font-semibold tracking-tight text-tm-ink">$11,764</strong> kept from $31,864 of work (ex GST)</p>
          <StackedBar parts={[
            { label: "Materials $8,920", share: 28, tone: "neutral" },
            { label: "Labour $11,180", share: 35, tone: "warm" },
            { label: "Profit $11,764", share: 37, tone: "green" },
          ]} />
          <p className="mt-3 text-[13px] text-tm-muted">Materials come from receipts linked to jobs. Labour is hours on the job times each person&apos;s cost rate, set in Team.</p>
          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-tm-hairline pt-4 sm:grid-cols-3">
            <div><dt className="text-[13px] text-tm-muted">Margin</dt><dd className="text-lg font-semibold">37% <span className="text-[13px] text-tm-cta">up from 33%</span></dd></div>
            <div><dt className="text-[13px] text-tm-muted">Profit per job</dt><dd className="text-lg font-semibold">$184</dd></div>
            <div><dt className="text-[13px] text-tm-muted">Profit per hour on the job</dt><dd className="text-lg font-semibold">$18</dd></div>
          </dl>
        </DashCard>
        <DashCard as="section" tone="outline" className="bg-tm-surface!">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><CardHeading>Next 30 days</CardHeading><p className="text-[13px] text-tm-muted">Expected, not promised</p></div>
          <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
            {[["Coming in", "$9,860"], ["Going out", "$2,410"], ["Set aside for BAS", "$2,774"]].map(([label, value]) => (
              <div key={label}><dt className="text-[13px] text-tm-muted">{label}</dt><dd className="text-2xl font-semibold">{value}</dd></div>
            ))}
          </dl>
          <CashFlowChart weeks={cashFlow} />
          <p className="mt-2 text-[13px] text-tm-muted">BAS due 28 Feb: GST of $3,186.36 collected, less $412.00 paid on expenses. An estimate from your records, not tax advice.</p>
          <TextLink href="/dashboard/reports">See BAS</TextLink>
        </DashCard>
        <DashCard as="section" tone="outline" className="min-w-0 bg-tm-surface! p-3">
          <CardHeading className="mb-4 px-3 pt-2">Profit by job type</CardHeading>
          <DashboardTable label="Profit by job type" columns={columns} rows={jobs.map(([type, count, average, margin, hours]) => [
            type, count, average, <div key="margin" className="min-w-[55px]">{margin}%<Meter value={margin} max={50} /></div>, hours,
          ])} />
        </DashCard>
        <div className="space-y-3">
          <DashboardNote tone="warning" icon="alert"><strong className="font-semibold">Blocked drains take 1.6 hours, but you quote 1.</strong> That is about $1,520 of unpaid time over 22 jobs. Raising the drain price from $260 to $330 would cover it.<div><TextLink href={editorHref}>Edit price list</TextLink></div></DashboardNote>
          <DashboardNote tone="positive"><strong className="font-semibold">Hot water pays best.</strong> 41% margin and $1,420 a job. It is 6% of your website traffic. Put it first on your site.<div><TextLink href={editorHref}>Edit site</TextLink></div></DashboardNote>
        </div>
      </div>
    </InsightsPage>
  );
}
