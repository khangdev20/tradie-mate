"use client";

import { useState } from "react";
import {
  DashboardTable,
  SampleAction,
  Segmented,
  type Column,
  StatusText,
  type StatusTone,
} from "@tradiemate/ui";
import { invoices } from "../_data/invoices";
import { payouts } from "../_data/payouts";

const invoiceColumns: Column[] = [
  { header: "Invoice" }, { header: "Customer" }, { header: "Tradie" }, { header: "Amount", numeric: true },
  { header: "Status" }, { header: "When" }, { header: "Action" },
];
const payoutColumns: Column[] = [{ header: "Date" }, { header: "Amount", numeric: true }, { header: "Status" }, { header: "Destination" }];
const options = [{ value: "invoices", label: "Invoices" }, { value: "payouts", label: "Payouts" }] as const;
const tones: Record<string, StatusTone> = { Overdue: "danger", Paid: "positive", Sent: "neutral", Draft: "neutral", Scheduled: "warning" };

export function PaymentTables() {
  const [view, setView] = useState<(typeof options)[number]["value"]>("invoices");
  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Payment view" options={[...options]} value={view} onChange={setView} />
        <StatusText emphasis="quiet">Xero synced today 9:02 am</StatusText>
      </div>
      {view === "invoices" ? (
        <>
          <DashboardTable label="Invoices" columns={invoiceColumns}
            rows={invoices.map(([id, customer, tradie, amount, status, when]) => [
              <strong key={id} className="whitespace-nowrap font-semibold">{id}</strong>, customer, tradie, amount,
              <StatusText key="status" tone={tones[status]}>{status}</StatusText>, when,
              status === "Overdue" || status === "Draft" ? <SampleAction key="action" size="sm" variant="outline">{status === "Overdue" ? "Send reminder" : "Send"}</SampleAction> : null,
            ])} />
          <p className="text-[13px] text-tm-muted">Showing 7 of 41. Card payments include the Stripe fee. About 1.65% of each card payment. Fees this month: $187.20</p>
        </>
      ) : (
        <DashboardTable label="Payouts" columns={payoutColumns} rows={payouts.map(([date, amount, status, destination]) => [
          date, amount, <StatusText key="status" tone={tones[status]}>{status}</StatusText>, destination,
        ])} />
      )}
    </div>
  );
}
