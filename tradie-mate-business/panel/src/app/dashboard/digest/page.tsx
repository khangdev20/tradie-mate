import { CardHeading, DashboardPage, TextLink, ButtonLink, Icon } from "@tradiemate/ui";
import { SampleDataTag } from "../../../components/states";

export const metadata = { title: "Weekly digest" };

const priorities = [
  { title: "Tom Ridley opened your $14,200 quote three times", note: "Last opened Sunday night. A call today could close it.", action: "Call Tom", href: "/dashboard/quotes" },
  { title: "14 backflow tests are due this month", note: "One text books most of them. Worth about $3,080.", action: "Text all 14", href: "/dashboard/insights/repeat" },
  { title: "Minh's plumbing licence ends 16 Dec", note: "He can upload the new one from the app.", action: "Remind Minh", href: "/dashboard/team" },
];

export default function DigestPage() {
  return (
    <DashboardPage currentHref="/dashboard/digest" width="digest" title="$4,015 paid. Best week since August."
      actions={<SampleDataTag />}
      contentClassName="overflow-hidden rounded-tm-card border border-tm-hairline bg-tm-surface"
      className="px-5 pt-2 sm:px-8"
      beforeHeader={
        <div className="px-5 pt-6 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-semibold"><span className="grid size-7 place-items-center rounded-lg bg-tm-cta text-tm-surface"><Icon name="briefcase" size={16} /></span>TradieMate</p>
            <p className="text-[13px] text-tm-muted">Monday 1 December</p>
          </div>
          <p className="mt-3 text-tm-small text-tm-muted">Dave&apos;s Plumbing · last week</p>
        </div>
      }>
      <dl className="mx-5 mt-5 grid grid-cols-3 overflow-hidden rounded-tm-control bg-tm-fill sm:mx-8">
        {[["Jobs done", "17"], ["Still owed", "$3,420"], ["Keep for BAS", "$2,774"]].map(([label, value]) => (
          <div key={label} className="border-r border-tm-hairline px-3 py-3 last:border-0 sm:px-4">
            <dt className="text-[12px] text-tm-muted">{label}</dt><dd className="text-lg font-semibold sm:text-[22px]">{value}</dd>
          </div>
        ))}
      </dl>
      <CardHeading className="px-5 pb-2 pt-6 sm:px-8">Three things for this week</CardHeading>
      <ol>
        {priorities.map((item, index) => (
          <li key={item.href} className="flex gap-3 border-t border-tm-hairline px-5 pt-3 sm:px-8">
            <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-tm-forest font-semibold text-tm-surface">{index + 1}</span>
            <div><h3 className="font-semibold">{item.title}</h3><p className="mt-1 text-[13px] text-tm-muted">{item.note}</p><TextLink href={item.href}>{item.action}</TextLink></div>
          </li>
        ))}
      </ol>
      <div className="px-5 py-5 sm:px-8"><ButtonLink href="/dashboard" fullWidth>Open your control panel</ButtonLink></div>
      <p className="border-t border-tm-hairline px-5 py-4 text-[13px] text-tm-muted sm:px-8">Sent to dave@davesplumbing.com.au every Monday at 6 am. Figures are estimates from your records. <TextLink href="/dashboard/settings">Change or stop these emails</TextLink></p>
    </DashboardPage>
  );
}
