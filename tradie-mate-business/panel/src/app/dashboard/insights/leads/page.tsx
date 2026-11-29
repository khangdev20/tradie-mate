import {
  CardHeading,
  DashCard,
  DashboardNote,
  DashboardTable,
  Meter,
  StackedBar,
  TextLink,
  type Column,
  cn,
} from "@tradiemate/ui";
import { InsightsPage } from "../InsightsPage";

export const metadata = { title: "Where work comes from" };

const sources = [
  { name: "Google search", enquiries: 41, jobs: 14, won: "34%", paid: "$8,960", share: 25.6, colorClassName: "bg-tm-forest" },
  { name: "Your website, direct", enquiries: 18, jobs: 7, won: "39%", paid: "$4,380", share: 12.5, colorClassName: "bg-tm-cta" },
  { name: "Past customers", enquiries: 9, jobs: 8, won: "89%", paid: "$6,720", share: 19.2,
    colorClassName: "bg-[color-mix(in_srgb,var(--tm-cta)_60%,var(--tm-on-forest-muted))]" },
  { name: "Referrals", enquiries: 6, jobs: 4, won: "67%", paid: "$5,200", share: 14.8,
    colorClassName: "bg-[color-mix(in_srgb,var(--tm-cta)_32%,var(--tm-on-forest-muted))]" },
  { name: "Facebook", enquiries: 12, jobs: 2, won: "17%", paid: "$640", share: 1.8, colorClassName: "bg-tm-hairline-strong" },
  { name: "hipages", enquiries: 8, jobs: 2, won: "25%", paid: "$1,050", share: 3.0,
    colorClassName: "bg-[color-mix(in_srgb,var(--tm-danger-dot)_44%,var(--tm-fill-soft))]" },
  { name: "Not recorded", enquiries: 6, jobs: 5, won: "83%", paid: "$8,100", share: 23.1, colorClassName: "bg-tm-hairline" },
];
const suburbs = [
  ["Paddington", 4120, "14 min"], ["Ashgrove", 5340, "18 min"], ["Milton", 3980, "12 min"],
  ["Bardon", 2210, "19 min"], ["Hamilton", 4060, "26 min"], ["Kelvin Grove", 840, "15 min"], ["Red Hill", 1180, "16 min"],
] as const;
const cols: Column[] = [{ header: "Where they found you" }, ...["Enquiries", "Jobs", "Won", "Paid"].map((header) => ({ header, numeric: true }))];

export default function InsightsLeadsPage() {
  return (
    <InsightsPage currentHref="/dashboard/insights/leads">
      <div className="grid items-start gap-4 xl:grid-cols-[1.4fr_1fr]">
        <DashCard as="section" tone="outline" className="min-w-0 bg-tm-surface! p-3">
          <div className="mb-4 px-3 pt-2">
            <CardHeading className="mb-3.5">Enquiries that turned into money</CardHeading>
            <StackedBar barClassName="h-4! rounded-md!" parts={sources.map(({ name, share, colorClassName }) => ({
              label: `${name} ${share.toFixed(1)}%`, share, colorClassName,
            }))} />
          </div>
          <DashboardTable label="Enquiries, jobs and payments by source" columns={cols} rows={sources.map(({ name, enquiries, jobs, won, paid, colorClassName }) => [
            <span key={name} className="inline-flex items-center gap-2.5"><span aria-hidden className={cn("size-2.5 shrink-0 rounded-sm", colorClassName)} />{name}</span>,
            enquiries, jobs, won, paid,
          ])} />
        </DashCard>
        <div className="space-y-3">
          <DashboardNote tone="positive"><strong className="font-semibold">Past customers and referrals are 15% of enquiries but 34% of the money.</strong> 14 past customers are due a service. A text to them is worth more than a week of ads.<div><TextLink href="/dashboard/insights/repeat">See who</TextLink></div></DashboardNote>
          <DashboardNote tone="warning" icon="alert"><strong className="font-semibold">Facebook brought 12 enquiries and 2 small jobs.</strong> If you pay for those ads, that is the place to cut first.</DashboardNote>
          <DashCard as="section" tone="outline" className="bg-tm-surface!">
            <CardHeading lead="Bar is money. Right is average drive from your base.">Paid work by suburb</CardHeading>
            <ul className="mt-3 space-y-2.5">
              {suburbs.map(([suburb, total, drive]) => (
                <li key={suburb} className="grid grid-cols-[minmax(72px,1fr)_minmax(24px,1fr)_auto_auto] items-center gap-2 text-[13px]">
                  <span>{suburb}</span><Meter value={total} max={5340} /><span className="tabular-nums">${total.toLocaleString("en-AU")}</span><span className="text-tm-muted">{drive}</span>
                </li>
              ))}
            </ul>
          </DashCard>
        </div>
      </div>
    </InsightsPage>
  );
}
