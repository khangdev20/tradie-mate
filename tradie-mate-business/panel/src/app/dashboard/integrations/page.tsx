import {
  CardHeading,
  DashCard,
  DashboardPage,
  SampleAction,
  TextLink,
  Icon,
  Pill,
  StatusText,
  type IconName,
} from "@tradiemate/ui";

export const metadata = { title: "Integrations" };

const integrations: {
  name: string; description: string; icon: IconName; detail?: string; action?: string; connected?: boolean; later?: boolean;
}[] = [
  { name: "Stripe", description: "Card payments and payouts to your bank.", icon: "card", connected: true, detail: "Payouts to account ending 4821" },
  { name: "Xero", description: "Sends every invoice and payment to your books.", icon: "chart", connected: true, detail: "Last synced today, 9:02 am", action: "Disconnect" },
  { name: "MYOB", description: "Same as Xero, for businesses that use MYOB.", icon: "receipt", action: "Connect MYOB" },
  { name: "Google Business Profile", description: "Show your hours and reviews when people search on Google.", icon: "globe", action: "Connect Google" },
  { name: "Calendar", description: "Jobs show up in Google or Apple Calendar, with the time and suburb only.", icon: "calendar", action: "Connect Calendar" },
  { name: "Facebook page", description: "Post your recent work and reviews to your page.", icon: "message", action: "Connect Facebook" },
  { name: "Webhooks and API", description: "Send new enquiries and paid invoices to other tools. For larger businesses.", icon: "puzzle", later: true },
];

export default function IntegrationsPage() {
  return (
    <DashboardPage currentHref="/dashboard/integrations" title="Integrations"
      lead="Connect the tools the business already uses. You stay in control, and can disconnect any time.">
      <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {integrations.map((item) => (
          <DashCard key={item.name} as="article" className="flex min-h-[192px] flex-col items-start gap-3">
            <div className="flex w-full flex-wrap items-center gap-2">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-tm-surface"><Icon name={item.icon} size={18} /></span>
              <CardHeading>{item.name}</CardHeading>
              {item.connected ? <StatusText className="ml-auto">Connected</StatusText> : null}
              {item.later ? <Pill tone="outline" className="ml-auto">LATER</Pill> : null}
            </div>
            <p className="text-tm-small text-tm-muted">{item.description}</p>
            {item.detail ? <p className="text-[13px] text-tm-muted">{item.detail}</p> : null}
            {item.action ? <SampleAction className="mt-auto" size="sm" variant="outline">{item.action}</SampleAction> : null}
            {item.name === "Stripe" ? <p className="text-[13px] text-tm-muted">Needed for payments. Change the bank account in <TextLink href="/dashboard/settings">Settings</TextLink>.</p> : null}
          </DashCard>
        ))}
      </div>
      <p className="mt-5 max-w-prose text-tm-small text-tm-muted">TradieMate only asks for the access each tool needs. Accounting tools get invoices and payments. Calendars get job times, not customer details.</p>
    </DashboardPage>
  );
}
