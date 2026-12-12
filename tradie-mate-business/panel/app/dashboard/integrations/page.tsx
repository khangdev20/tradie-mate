import { DashboardPage } from "@tradiemate/ui";
import { SampleDataTag } from "../../../components/states";
import { IntegrationsBoard } from "./IntegrationsBoard";

export const metadata = { title: "Integrations" };

export default function IntegrationsPage() {
  return (
    <DashboardPage currentHref="/dashboard/integrations" title="Integrations" actions={<SampleDataTag />}
      lead="Connect the tools the business already uses. You stay in control, and can disconnect any time.">
      <IntegrationsBoard />
      <p className="mt-5 max-w-[640px] text-[13px] leading-[19px] text-tm-muted">TradieMate only asks for the access each tool needs. Accounting tools get invoices and payments. Calendars get job times, not customer details.</p>
    </DashboardPage>
  );
}