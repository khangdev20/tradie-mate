"use client";

import { useState } from "react";
import {
  Button,
  DashboardTable,
  SampleAction,
  Segmented,
  StatusDot,
  type Column,
  type StatusTone,
} from "@tradiemate/ui";
import { invoices } from "../_data/invoices";
import { payouts } from "../_data/payouts";

const invoiceColumns: Column[] = [
  { header: "Invoice", width: 80 },
  { header: "Customer" },
  { header: "Tradie", width: 70 },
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
  const [sent, setSent] = useState<Record<string, boolean>>({});
  return (
    <div>
      <div className="mt-[22px] flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Payment view" className="w-fit" options={[...options]} value={view} onChange={setView} />
        <span className="inline-flex items-center gap-2 text-[13px] text-tm-os-muted">
          <StatusDot tone="positive" />
          Xero synced today 9:02 am
        </span>
      </div>
      {view === "invoices" ? (
        <div className="mt-3.5">
          <DashboardTable label="Invoices" columns={invoiceColumns}
            rows={invoices.map(([id, customer, tradie, amount, status, when]) => [
              <span key={id} className="whitespace-nowrap font-medium">{id}</span>,
              customer,
              <span className="text-tm-os-muted" key="tradie">{tradie}</span>,
              amount,
              <PlainStatus key="status" tone={tones[status] ?? "neutral"}>{status}</PlainStatus>,
              <span className="text-tm-os-muted" key="when">{when}</span>,
              status === "Overdue" ? (
                <Button key="action" size="sm" variant="secondary" disabled={!!sent[id]} onClick={() => setSent((current) => ({ ...current, [id]: true }))}>
                  {sent[id] ? "Reminder sent" : "Send reminder"}
                </Button>
              ) : status === "Draft" ? <SampleAction key="action" size="sm" variant="secondary">Send</SampleAction> : null,
            ])} />
          <div className="mt-3 flex flex-wrap justify-between gap-2 text-[13px] text-tm-os-muted">
            <span>Showing 7 of 41. Card payments include the Stripe fee. About 1.65% of each card payment.</span>
            <span>Fees this month: $187.20</span>
          </div>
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
    </div>
  );
}