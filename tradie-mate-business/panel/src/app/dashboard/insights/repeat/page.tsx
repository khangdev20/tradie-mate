import { DashboardNote, MetricCards, SampleAction, Tag } from "@tradiemate/ui";
import { InsightsPage } from "../InsightsPage";
import { repeatDue, repeatQuiet } from "../../_data/insights";

export const metadata = { title: "Repeat work" };

export default function InsightsRepeatPage() {
  return (
    <InsightsPage currentHref="/dashboard/insights/repeat">
      <MetricCards items={[
        { label: "Customers who came back", value: "38%", note: <span className="text-tm-cta">Up from 31% last year</span> },
        { label: "Repeat work this quarter", value: "$11,920", note: "34% of all work" },
        { label: "Due in the next 60 days", value: "$17,580", note: "30 jobs you could book now" },
      ]} />
      <div className="mt-[18px] grid items-start gap-[18px] xl:grid-cols-[1.5fr_1fr]">
        <section className="tm-metric min-w-0 rounded-tm-card border border-tm-hairline bg-tm-surface px-2! pt-[18px]! pb-1.5!">
          <div className="px-4 pb-2.5">
            <h2 className="font-semibold">Work that is due</h2>
            <p className="mt-0.5 text-[13px] text-tm-muted">Worked out from past jobs. Set which jobs repeat in your price list.</p>
          </div>
          <ul aria-label="Work that is due">
            {repeatDue.map(({ work, customer, due, dueTone, value, action }, index) => (
              <li key={work} className="flex min-h-11 flex-wrap items-center gap-3 border-b border-tm-os-row-line px-4 py-2 text-[13px] last:border-b-0 pointer-coarse:min-h-11">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{work}</span>
                  <span className="block text-tm-muted">{customer}</span>
                </span>
                <span className="w-[160px] shrink-0"><Tag tone={dueTone} dot={false} className="h-[22px]! rounded-full!">{due}</Tag></span>
                <span className="w-[100px] shrink-0 text-right font-semibold tabular-nums">{value}</span>
                <span className="flex w-[150px] shrink-0 justify-end">
                  <SampleAction variant={index === 0 ? "primary" : "secondary"} size="sm">{action}</SampleAction>
                </span>
              </li>
            ))}
          </ul>
        </section>
        <div className="flex flex-col gap-3">
          <DashboardNote tone="positive" className="rounded-tm-card! px-5! py-[18px]! leading-[21px]">
            <strong className="font-semibold">Text before you need the work.</strong> The 14 backflow tests are a law requirement, so most people say yes. Last year 11 of 13 booked after one text.
          </DashboardNote>
          <section className="tm-metric rounded-tm-card border border-tm-hairline bg-tm-surface px-5 py-[18px]">
            <h2 className="text-[13px]! font-semibold">Good customers gone quiet</h2>
            <p className="mt-0.5 mb-1.5 text-[13px] text-tm-muted">Spent the most, no job in 12 months or more. 23 in total.</p>
            <ul>
              {repeatQuiet.map(([name, note, amount]) => (
                <li key={name} className="flex min-h-10 items-center gap-2.5 border-b border-tm-grid-line py-1.5 text-[13px] last:border-b-0">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{name}</span>
                    <span className="block text-tm-muted">{note}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">{amount}</span>
                </li>
              ))}
            </ul>
            <SampleAction variant="secondary" size="sm" className="mt-3">Write to all 23</SampleAction>
          </section>
        </div>
      </div>
    </InsightsPage>
  );
}