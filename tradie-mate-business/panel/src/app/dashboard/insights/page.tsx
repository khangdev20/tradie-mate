import {
  CashFlowChart,
  DashboardNote,
  DashboardTable,
  StackedBar,
  Tag,
  TextLink,
  type Column,
} from "@tradiemate/ui";
import { InsightsPage } from "./InsightsPage";
import { editorHref } from "../_links";
import { cashFlow, profitByJobType } from "../_data/insights";

export const metadata = { title: "Money insights" };

const columns: Column[] = [
  { header: "Job type" },
  { header: "Jobs", numeric: true, width: 44 },
  { header: "Avg", numeric: true, width: 76 },
  { header: "Margin", width: 140 },
  { header: "Quoted / real", numeric: true, width: 100 },
];

export default function InsightsMoneyPage() {
  return (
    <InsightsPage currentHref="/dashboard/insights">
      <div className="grid gap-[18px] xl:grid-cols-[1.25fr_1fr]">
        <section className="tm-metric rounded-tm-card border border-tm-hairline bg-tm-surface px-6! py-[22px]!">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Profit, last 90 days</h2>
            <Tag tone="positive" dot={false} className="h-[22px]! rounded-full!">Margin 37%</Tag>
          </div>
          <p className="mt-2.5 mb-4 flex flex-wrap items-baseline gap-x-3 text-[13px] text-tm-muted">
            <strong className="text-[24px]! font-semibold tracking-[-0.4px] text-tm-ink">$11,764</strong> kept from $31,864 of work (ex GST)
          </p>
          <StackedBar
            barClassName="h-[18px]! rounded-md!"
            legendClassName="gap-x-[22px]! text-[13px]!"
            parts={[
              { label: "Materials $8,920", share: 28, colorClassName: "bg-tm-hairline-strong" },
              { label: "Labour $11,180", share: 35, colorClassName: "bg-tm-os-labour" },
              { label: "Profit $11,764", share: 37, colorClassName: "bg-tm-forest" },
            ]}
          />
          <p className="mt-3 text-[12px] text-tm-muted">Materials come from receipts linked to jobs. Labour is hours on the job times each person&apos;s cost rate, set in Team.</p>
          <dl className="mt-[18px] grid grid-cols-2 gap-7 border-t border-tm-grid-line pt-4 sm:grid-cols-3">
            <div><dt className="text-[13px] text-tm-muted">Margin</dt><dd className="mt-0.5 text-[15px]! font-semibold">37% <span className="text-[13px] font-medium text-tm-cta">up from 33%</span></dd></div>
            <div><dt className="text-[13px] text-tm-muted">Profit per job</dt><dd className="mt-0.5 text-[15px]! font-semibold">$184</dd></div>
            <div><dt className="text-[13px] text-tm-muted">Profit per hour on the job</dt><dd className="mt-0.5 text-[15px]! font-semibold">$18</dd></div>
          </dl>
        </section>
        <section className="tm-metric rounded-tm-card border border-tm-hairline bg-tm-surface px-6! py-[22px]!">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Next 30 days</h2>
            <p className="text-[13px] text-tm-muted">Expected, not promised</p>
          </div>
          <dl className="mt-2.5 flex flex-wrap gap-x-7 gap-y-2">
            {[["Coming in", "$9,860"], ["Going out", "$2,410"], ["Set aside for BAS", "$2,774"]].map(([label, value]) => (
              <div key={label}><dt className="text-[13px] text-tm-muted">{label}</dt><dd className="text-[20px]! font-semibold tabular-nums">{value}</dd></div>
            ))}
          </dl>
          <CashFlowChart weeks={cashFlow} />
          <p className="mt-3 text-[12px] leading-[17px] text-tm-muted">
            BAS due 28 Feb: GST of $3,186.36 collected, less $412.00 paid on expenses. An estimate from your records, not tax advice.{" "}
            <TextLink href="/dashboard/reports">See BAS</TextLink>
          </p>
        </section>
      </div>
      <div className="mt-[18px] grid items-start gap-[18px] xl:grid-cols-[1.25fr_1fr]">
        <section className="tm-metric min-w-0 rounded-tm-card border border-tm-hairline bg-tm-surface px-2! pt-[18px]! pb-1.5!">
          <h2 className="px-4 pb-2.5 font-semibold">Profit by job type</h2>
          <DashboardTable label="Profit by job type" columns={columns} rows={profitByJobType.map(({ type, jobs, avg, margin, barColor, hours, overHours }) => [
            type,
            jobs,
            avg,
            <span key="margin" className="flex w-full items-center gap-2.5">
              <span aria-hidden className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-[5px] bg-tm-hairline">
                <span className={`block h-full ${barColor}`} style={{ width: `${margin * 2}%` }} />
              </span>
              <span className="w-9 shrink-0 text-right font-semibold tabular-nums">{margin}%</span>
            </span>,
            <span key="hours" className={overHours ? "font-semibold text-tm-danger-text" : undefined}>{hours}</span>,
          ])} />
        </section>
        <div className="flex flex-col gap-3">
          <DashboardNote tone="warning" icon="alert" className="rounded-tm-card! px-5! py-[18px]! leading-[21px]">
            <strong className="font-semibold">Blocked drains take 1.6 hours, but you quote 1.</strong> That is about $1,520 of unpaid time over 22 jobs. Raising the drain price from $260 to $330 would cover it.
            <div><TextLink href={editorHref}>Edit price list</TextLink></div>
          </DashboardNote>
          <DashboardNote tone="positive" className="rounded-tm-card! px-5! py-[18px]! leading-[21px]">
            <strong className="font-semibold">Hot water pays best.</strong> 41% margin and $1,420 a job. It is 6% of your website traffic. Put it first on your site.
            <div><TextLink href={editorHref}>Edit site</TextLink></div>
          </DashboardNote>
        </div>
      </div>
    </InsightsPage>
  );
}