import { DashCard, DashboardPage, SampleAction } from "@tradiemate/ui";
import { PaymentTables } from "./PaymentTables";

export const metadata = { title: "Payments" };

const metrics = [
  { label: "Owed to you", value: "$3,420.00", note: "7 invoices" },
  { label: "Overdue", value: "$860.00", note: "2 invoices", warn: true },
  { label: "Paid this month", value: "$12,480.00", note: "GST $1,134.55 included" },
  { label: "Next payout", value: "$4,120.00", note: "Mon 1 Dec to account ending 4821" },
];

export default function PaymentsPage() {
  return (
    <DashboardPage currentHref="/dashboard/payments" title="Payments"
      lead="Invoices, money in and payouts for the whole business."
      actions={<><SampleAction variant="secondary" size="sm">Export for accountant</SampleAction><SampleAction size="sm">New invoice</SampleAction></>}>
      <dl className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ label, value, note, warn }) => (
          <DashCard key={label}>
            <dt className="text-[13px] text-tm-muted">{label}</dt>
            <dd className={`mt-1 text-[20px] font-semibold tracking-[-0.2px] tabular-nums ${warn ? "text-tm-warn-text" : ""}`}>{value}</dd>
            <dd className="mt-0.5 text-[13px] text-tm-muted">{note}</dd>
          </DashCard>
        ))}
      </dl>
      <PaymentTables />
    </DashboardPage>
  );
}