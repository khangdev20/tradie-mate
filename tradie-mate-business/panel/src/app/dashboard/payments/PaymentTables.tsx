"use client";

import { useRef, useState } from "react";
import {
  Button,
  DashboardTable,
  Segmented,
  StatusDot,
  type Column,
  type StatusTone,
} from "@tradiemate/ui";
import { payouts } from "../_data/payouts";
import { useInvoices, usePaymentsSummary, useRemindInvoice } from "../../../lib/queries/facade";
import { toInvoiceRow } from "../../../lib/adapters/payments";
import { ConfirmDialog } from "../../../components/confirm";
import { EmptyState, ErrorState, LoadingState, SampleDataTag } from "../../../components/states";
import { LoadMore } from "../../../components/load-more";

const invoiceColumns: Column[] = [
  { header: "Invoice", width: 80 },
  { header: "Customer" },
  { header: "Tradie", width: 110 },
  { header: "Amount", numeric: true, width: 100 },
  { header: "Status", width: 110 },
  { header: "When", width: 110 },
  { header: "Action", width: 120, srOnly: true },
];
const payoutColumns: Column[] = [
  { header: "Payout", width: 140 },
  { header: "To" },
  { header: "Amount", numeric: true, width: 140 },
  { header: "Status", width: 140 },
];
const options = [{ value: "invoices", label: "Invoices" }, { value: "payouts", label: "Payouts" }] as const;
const tones: Record<string, StatusTone> = { Overdue: "danger", Paid: "positive", Sent: "warning", Draft: "neutral", Scheduled: "positive" };

function PlainStatus({ tone, children }: { tone: StatusTone; children: string }) {
  return (
    <span className="inline-flex items-center gap-[7px] whitespace-nowrap text-[13px]">
      <StatusDot tone={tone} />
      {children}
    </span>
  );
}

export function PaymentTables() {
  const [view, setView] = useState<(typeof options)[number]["value"]>("invoices");
  const invoices = useInvoices();
  const summary = usePaymentsSummary();
  const remind = useRemindInvoice();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const intentKey = useRef("");
  const rows = invoices.items.map(toInvoiceRow);
  const confirmRow = rows.find((r) => r.id === confirmId);
  // Total behind the loaded page, so "25 of 41" is honest (ADR-0042 B2); undefined on older Core.
  const totalCount = summary.data?.invoiceCount;

  return (
    <div>
      <div className="mt-[22px] flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Payment view" className="w-fit" options={[...options]} value={view} onChange={setView} />
        {view === "payouts" ? <SampleDataTag /> : null}
      </div>
      {view === "invoices" ? (
        <div className="mt-3.5">
          {invoices.isLoading && <LoadingState label="Loading invoices" />}
          {invoices.error && <ErrorState message={invoices.error.message} onRetry={() => invoices.refetch()} />}
          {remind.error && <ErrorState message={remind.error.message} />}
          {!invoices.isLoading && !invoices.error && !rows.length ? (
            <EmptyState title="No invoices yet" message="Invoices you send will show up here." />
          ) : (
            <DashboardTable label="Invoices" columns={invoiceColumns}
              rows={rows.map((r) => [
                <span key={r.id} className="whitespace-nowrap font-medium">{r.number}</span>,
                r.customer,
                <span key="tradie" className="text-tm-os-muted">{r.tradie}</span>,
                r.amount,
                <PlainStatus key="status" tone={tones[r.status] ?? "neutral"}>{r.status}</PlainStatus>,
                <span className="text-tm-os-muted" key="when">{r.when}</span>,
                r.overdue ? (
                  <Button key="action" size="sm" variant="secondary" disabled={remind.isPending}
                    onClick={() => { intentKey.current = crypto.randomUUID(); setConfirmId(r.id); }}>
                    Send reminder
                  </Button>
                ) : null,
              ])} />
          )}
          {invoices.data && rows.length ? (
            <LoadMore loaded={rows.length} noun="invoices" total={totalCount} hasMore={!!invoices.hasNextPage}
              loading={invoices.isFetchingNextPage} onLoadMore={() => { void invoices.fetchNextPage(); }} />
          ) : null}
        </div>
      ) : (
        <div className="mt-3.5">
          <DashboardTable label="Payouts" columns={payoutColumns} rows={payouts.map(([date, amount, status, destination]) => [
            <span className="font-medium" key="date">{date}</span>,
            <span className="text-tm-os-muted" key="to">{destination}</span>,
            amount,
            <PlainStatus key="status" tone={tones[status] ?? "neutral"}>{status}</PlainStatus>,
          ])} />
          <p className="mt-3.5 max-w-[620px] text-[13px] leading-[19px] text-tm-os-muted">
            Customers pay the business, and Stripe pays out to the business bank account each Monday. TradieMate never holds your money. Individual tradies do not see payouts unless you give them access.
          </p>
        </div>
      )}
      <ConfirmDialog
        open={!!confirmId}
        title="Send a payment reminder?"
        confirmLabel="Send reminder"
        pending={remind.isPending}
        onCancel={() => setConfirmId(null)}
        onConfirm={() => {
          if (!confirmId) return;
          remind.mutate({ id: confirmId, idempotencyKey: intentKey.current }, { onSuccess: () => setConfirmId(null) });
        }}
      >
        We&apos;ll text <strong>{confirmRow?.customer}</strong> a reminder about invoice <strong>{confirmRow?.number}</strong> ({confirmRow?.amount}).
      </ConfirmDialog>
    </div>
  );
}