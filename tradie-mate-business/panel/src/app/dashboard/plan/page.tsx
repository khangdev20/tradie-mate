import {
  CardHeading,
  DashboardPage,
  Eyebrow,
  LeaderRow,
  SampleAction,
  TextLink,
  TornPanel,
  Icon,
} from "@tradiemate/ui";

export const metadata = { title: "Plan and billing" };

const effects = [
  ["Your own domain stops showing your site", "People who visit it see a page saying the site has moved."],
  ["Your free profile page stays", "Customers can still find, book and pay you on TradieMate."],
  ["Your edits are kept", "Add the website back and it is as you left it."],
];

export default function PlanPage() {
  return (
    <DashboardPage currentHref="/dashboard/plan" title="Plan and billing" lead="One plan, one bill. The website is an add-on to your TradieMate plan.">
      <div className="mt-8 grid items-start gap-7 xl:grid-cols-[minmax(0,440px)_minmax(0,1fr)] xl:gap-12">
        <TornPanel>
          <div className="flex items-baseline justify-between gap-2 border-b border-dashed border-tm-hairline-strong pb-3">
            <Eyebrow>YOUR PLAN</Eyebrow><p className="text-[13px] text-tm-muted">Next bill 1 Dec</p>
          </div>
          <div className="pt-2"><LeaderRow label="TradieMate Solo" value="$19.00" /><LeaderRow label="Website add-on" value="$15.00" /><LeaderRow label="GST included" value="$3.09" /><LeaderRow label="Total a month" value="$34.00" strong /></div>
          <p className="mt-4 flex items-center gap-2 border-t border-dashed border-tm-hairline-strong pt-3 text-tm-muted"><Icon name="card" size={20} />Visa ending 4242</p>
        </TornPanel>
        <section>
          <CardHeading>If you remove the website</CardHeading>
          <ul className="mt-2 divide-y divide-tm-hairline border-y border-tm-hairline">
            {effects.map(([title, description]) => (
              <li key={title} className="py-3"><h3 className="font-semibold">{title}</h3><p className="mt-1 text-tm-small text-tm-muted">{description}</p></li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-x-4"><SampleAction variant="secondary" size="sm">Remove the website</SampleAction><TextLink href="/dashboard/intro">View website add-on</TextLink></div>
        </section>
      </div>
    </DashboardPage>
  );
}
