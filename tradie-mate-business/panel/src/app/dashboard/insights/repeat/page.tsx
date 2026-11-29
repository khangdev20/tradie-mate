import { CardHeading, DashCard, DashboardNote, DashboardTable, LeaderRow, MetricCards, SampleAction, type Column } from "@tradiemate/ui";
import { InsightsPage } from "../InsightsPage";

export const metadata = { title: "Repeat work" };

const due = [
  ["Backflow test (yearly)", "14 customers", "Due this month", "$3,080", "Text all 14"],
  ["Hot water over 8 years old", "9 customers", "Likely to fail soon", "$12,780", "Offer a check"],
  ["Grease trap (every 6 weeks)", "Hamilton Cafe", "Due 15 Dec", "$640", "Book it"],
  ["Annual gas check", "6 customers", "Due in January", "$1,080", "Remind in Jan"],
];
const quiet = [
  ["Milton Court BC", "14 jobs · last in Oct", "$8,420"], ["George Hall", "4 jobs · 3 rentals · last in Oct", "$1,960"],
  ["Belinda Ross", "3 jobs · last 14 months ago", "$1,410"], ["Coorparoo Dental", "5 jobs · last 13 months ago", "$2,150"],
];
const columns: Column[] = [{ header: "Work" }, { header: "Customer" }, { header: "Due" }, { header: "Value", numeric: true }, { header: "Action" }];

export default function InsightsRepeatPage() {
  return (
    <InsightsPage currentHref="/dashboard/insights/repeat">
      <MetricCards items={[
        { label: "Customers who came back", value: "38%", note: "Up from 31% last year" },
        { label: "Repeat work this quarter", value: "$11,920", note: "34% of all work" },
        { label: "Due in the next 60 days", value: "$17,580", note: "30 jobs you could book now" },
      ]} />
      <div className="mt-5 grid items-start gap-4 xl:grid-cols-[1.5fr_1fr]">
        <DashCard as="section" tone="outline" className="min-w-0 bg-tm-surface! p-3">
          <CardHeading className="mb-4 px-3 pt-2" lead="Worked out from past jobs. Set which jobs repeat in your price list.">Work that is due</CardHeading>
          <DashboardTable label="Work that is due" columns={columns} rows={due.map(([work, customer, date, value, action], index) => [
            work, customer, date, value, <SampleAction key="action" variant={index === 0 ? "primary" : "secondary"} size="sm">{action}</SampleAction>,
          ])} />
        </DashCard>
        <div className="space-y-3">
          <DashboardNote tone="positive"><strong className="font-semibold">Text before you need the work.</strong> The 14 backflow tests are a law requirement, so most people say yes. Last year 11 of 13 booked after one text.</DashboardNote>
          <DashCard as="section" tone="outline" className="bg-tm-surface!">
            <CardHeading lead="Spent the most, no job in 12 months or more. 23 in total.">Good customers gone quiet</CardHeading>
            <div className="mt-2">
              {quiet.map(([name, note, amount]) => <LeaderRow key={name} label={<><strong className="block font-medium">{name}</strong><span className="text-[13px] text-tm-muted">{note}</span></>} value={amount} />)}
            </div>
            <SampleAction variant="secondary" size="sm" className="mt-3">Write to all 23</SampleAction>
          </DashCard>
        </div>
      </div>
    </InsightsPage>
  );
}
