import { DashboardPage, MetricCards, SampleAction } from "@tradiemate/ui";
import { PaymentTables } from "./PaymentTables";

export const metadata = { title: "Payments" };

export default function PaymentsPage() {
  return (
    <DashboardPage currentHref="/dashboard/payments" title="Payments"
      lead="Invoices, money in and payouts for the whole business."
      actions={<><SampleAction variant="outline" size="sm">Export for accountant</SampleAction><SampleAction size="sm">New invoice</SampleAction></>}>
      <div className="mt-6">
        <MetricCards items={[
          { label: "Owed to you", value: "$3,420.00", note: "7 invoices" },
          { label: "Overdue", value: "$860.00", note: "2 invoices" },
          { label: "Paid this month", value: "$12,480.00", note: "GST $1,134.55 included" },
          { label: "Next payout", value: "$4,120.00", note: "Mon 1 Dec to account ending 4821" },
        ]} />
      </div>
      <PaymentTables />
    </DashboardPage>
  );
}
