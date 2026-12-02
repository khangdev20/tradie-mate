import {
  ButtonLink,
  DashboardNote,
  DashboardTable,
  StackedBar,
  type Column,
  cn,
} from "@tradiemate/ui";
import { InsightsPage } from "../InsightsPage";
import { leadSources, leadSuburbs } from "../../_data/insights";

export const metadata = { title: "Where work comes from" };

const cols: Column[] = [
  { header: "Where they found you" },
  { header: "Enquiries", numeric: true, width: 90 },
  { header: "Jobs", numeric: true, width: 70 },
  { header: "Won", numeric: true, width: 80 },
  { header: "Paid", numeric: true, width: 110 },
];

export default function InsightsLeadsPage() {
  return (
    <InsightsPage currentHref="/dashboard/insights/leads">
      <div className="grid items-start gap-[18px] xl:grid-cols-[1.4fr_1fr]">
        <section className="tm-metric min-w-0 rounded-tm-card border border-tm-hairline bg-tm-surface px-2! pt-[18px]! pb-2.5!">
          <div className="px-4">
            <h2 className="font-semibold">Enquiries that turned into money</h2>
            <StackedBar
              legend={false}
              barClassName="h-4! rounded-md! my-3.5!"
              parts={leadSources.map(({ name, share, colorClassName }) => ({ label: name, share, colorClassName }))}
            />
          </div>
          <DashboardTable label="Enquiries, jobs and payments by source" columns={cols} rows={leadSources.map(({ name, enquiries, jobs, won, paid, colorClassName }) => [
            <span key={name} className="inline-flex items-center gap-2.5"><span aria-hidden className={cn("size-2.5 shrink-0 rounded-[3px]", colorClassName)} />{name}</span>,
            enquiries, jobs, won, <span key="paid" className="font-semibold">{paid}</span>,
          ])} />
        </section>
        <div className="flex flex-col gap-3">
          <DashboardNote tone="positive" className="rounded-tm-card! px-5! py-[18px]! leading-[21px]">
            <span className="flex-1"><strong className="font-semibold">Past customers and referrals are 15% of enquiries but 34% of the money.</strong> 14 past customers are due a service. A text to them is worth more than a week of ads.</span>
            <ButtonLink href="/dashboard/insights/repeat" size="sm" variant="secondary" className="shrink-0">See who</ButtonLink>
          </DashboardNote>
          <DashboardNote tone="warning" icon="alert" className="rounded-tm-card! px-5! py-[18px]! leading-[21px]">
            <strong className="font-semibold">Facebook brought 12 enquiries and 2 small jobs.</strong> If you pay for those ads, that is the place to cut first.
          </DashboardNote>
          <section className="tm-metric rounded-tm-card border border-tm-hairline bg-tm-surface px-5 py-[18px]">
            <h2 className="text-[13px]! font-semibold">Paid work by suburb</h2>
            <p className="mt-0.5 mb-2 text-[13px] text-tm-muted">Bar is money. Right is average drive from your base.</p>
            <ul>
              {leadSuburbs.map(([suburb, total, drive]) => (
                <li key={suburb} className="flex min-h-[34px] items-center gap-2.5 text-[13px]">
                  <span className="w-[110px] shrink-0">{suburb}</span>
                  <span aria-hidden className="h-3 min-w-0 flex-1 overflow-hidden rounded-[5px] bg-tm-hairline">
                    <span className="block h-full bg-tm-forest" style={{ width: `${total / 5340 * 100}%` }} />
                  </span>
                  <span className="w-[70px] shrink-0 text-right tabular-nums">${total.toLocaleString("en-AU")}</span>
                  <span className="w-[62px] shrink-0 text-right text-tm-muted tabular-nums">{drive}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </InsightsPage>
  );
}