'use client'

import { DashCard, DashboardPage, SampleAction } from "@tradiemate/ui";
import { PaymentTables } from "./PaymentTables";
import { usePaymentsSummary } from "../../../lib/queries/facade";
import { toPaymentMetrics } from "../../../lib/adapters/payments";
import { ErrorState, LoadingState } from "../../../components/states";

export default function PaymentsPage() {
  const summary = usePaymentsSummary();
  const metrics = summary.data ? toPaymentMetrics(summary.data) : [];
  return (
    <DashboardPage currentHref="/dashboard/payments" title="Payments"
      lead="Invoices, money in and payouts for the whole business."
      actions={<><SampleAction variant="secondary" size="sm">Export for accountant</SampleAction><SampleAction size="sm">New invoice</SampleAction></>}>
      {summary.isLoading && <LoadingState label="Loading payments" rows={2} />}
      {summary.error && <ErrorState message={summary.error.message} onRetry={() => summary.refetch()} />}
      {metrics.length ? (
        <dl className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map(({ label, value, note, warn }) => (
            <DashCard key={label}>
              <dt className="text-[13px] text-tm-muted">{label}</dt>
              <dd className={`mt-1 text-[20px] font-semibold tracking-[-0.2px] tabular-nums ${warn ? "text-tm-warn-text" : ""}`}>{value}</dd>
              <dd className="mt-0.5 text-[13px] text-tm-muted">{note}</dd>
            </DashCard>
          ))}
        </dl>
      ) : null}
      <PaymentTables />
    </DashboardPage>
  );
}