import {
  DashCard,
  DashboardPage,
  WebsiteAddress,
  BackLink,
  ButtonLink,
  Icon,
  type IconName,
} from "@tradiemate/ui";
import { SampleDataTag } from "../../../components/states";

export const metadata = { title: "Your own website" };

const benefits: { title: string; note: string; icon: IconName }[] = [
  { title: "Your look", note: "Pick a style, then edit the words and photos.", icon: "pen" },
  { title: "Your web address", note: "Use davesplumbing.com.au, not our link.", icon: "globe" },
  { title: "Bookings and payments as now", note: "Customers book and pay you from your site.", icon: "card" },
];

export default function SiteIntroPage() {
  return (
    <DashboardPage currentHref="/dashboard/intro" width="phone" title="Your own website"
      lead="You already have a free profile page. Add a website if you want your own look and your own web address."
      contentClassName="flex min-h-[760px] flex-col overflow-hidden rounded-tm-feature border border-tm-hairline"
      className="px-5" beforeHeader={<div className="flex items-center justify-between gap-2 px-5 pt-4"><BackLink href="/dashboard/plan">Profile</BackLink><SampleDataTag /></div>}>
      <div className="mt-4 px-5">
        <DashCard className="p-3!">
          <div className="overflow-hidden rounded-[10px] bg-tm-surface">
            <WebsiteAddress>davesplumbing.com.au</WebsiteAddress>
            <div className="p-4">
              <p className="text-[12px] font-semibold">Dave&apos;s Plumbing</p>
              <h2 className="mt-3 max-w-[230px] text-[19px] font-semibold leading-tight tracking-tight">Hot water, drains and bathrooms in Brisbane</h2>
              <div aria-hidden className="mt-3 flex gap-2"><span className="h-6 w-20 rounded-md bg-tm-cta" /><span className="h-6 w-16 rounded-md bg-tm-fill-button" /></div>
            </div>
          </div>
        </DashCard>
        <ul className="mt-3 divide-y divide-tm-hairline">
          {benefits.map(({ title, note, icon }) => (
            <li key={title} className="flex gap-3 py-3"><Icon name={icon} size={20} className="mt-0.5 shrink-0 text-tm-cta" /><div><h2 className="font-semibold">{title}</h2><p className="mt-1 text-[13px] text-tm-muted">{note}</p></div></li>
          ))}
        </ul>
      </div>
      <div className="mt-auto border-t border-tm-hairline px-5 py-5">
        <p className="flex items-baseline justify-between gap-2 text-tm-small text-tm-muted">Website add-on <strong className="text-tm-body font-semibold text-tm-ink">$15 a month</strong></p>
        <p className="mt-1 text-[13px] text-tm-muted">GST included. Cancel any time. Your free profile stays.</p>
        <ButtonLink href="/dashboard/templates" fullWidth className="mt-3">Set up my website</ButtonLink>
      </div>
    </DashboardPage>
  );
}
