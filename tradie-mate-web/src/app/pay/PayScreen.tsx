"use client";

// Customer pay-invoice screen — prototype UI only (no API wiring).
// Design: design/CustomerPay.dc.html. Built from src/components/ds.
import { useState } from "react";
import {
  AmountSummary,
  Button,
  ButtonLink,
  Icon,
  LineItem,
  LineItems,
  Notice,
  RadioList,
} from "@/components/ds";

type Method = "card" | "apple" | "payid";

export function PayScreen() {
  const [method, setMethod] = useState<Method>("card");
  const [paid, setPaid] = useState(false);

  if (paid) {
    return (
      <div className="flex flex-1 flex-col">
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <span aria-hidden className="inline-flex size-28 items-center justify-center rounded-full bg-tm-cta text-white">
            <Icon name="check" size={52} strokeWidth={2} />
          </span>
          <h1 className="mt-7 text-[24px] font-semibold tracking-[-0.4px]">Payment received</h1>
          <p className="mt-2.5 text-tm-small text-tm-muted">Receipt sent to sarah@email.com</p>
        </div>
        <div className="px-6 pb-6">
          <ButtonLink href="/home" size="lg" variant="secondary" fullWidth>
            Done
          </ButtonLink>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1 overflow-auto px-6 pt-8 pb-3">
        <p className="text-[14px] text-tm-muted">Jake Morgan · Plumber</p>
        <h1 className="mt-1.5 text-[28px] leading-tight font-semibold tracking-[-0.6px]">Invoice INV-0042</h1>
        <p className="mt-1.5 text-[14px] text-tm-muted">Blocked drain, Kitchen · 23 Nov</p>

        <LineItems>
          <LineItem name="Call-out fee" detail="1 × $90.00" amount="$90.00" />
          <LineItem name="Labour" detail="1.5 hrs × $95.00" amount="$142.50" />
          <LineItem name="Pipe fitting" detail="1 × $27.50" amount="$27.50" />
        </LineItems>

        <AmountSummary
          className="mt-4"
          lines={[
            { label: "Subtotal", value: "$260.00" },
            { label: "GST (10%)", value: "$26.00" },
          ]}
          total="$286.00"
        />

        <RadioList
          className="mt-6"
          label="Pay with"
          options={[
            { value: "card", label: "Card", icon: "card" },
            { value: "apple", label: "Apple Pay", icon: "phone" },
            { value: "payid", label: "PayID", description: "Pay from any Australian bank", icon: "bank" },
          ]}
          value={method}
          onChange={setMethod}
        />
      </div>

      <div className="border-t border-tm-hairline px-6 pt-4 pb-6">
        <Button size="lg" fullWidth onClick={() => setPaid(true)}>
          Pay $286.00
        </Button>
        <Notice className="mt-3" icon="lock">
          Paid straight to Jake. Secure payment.
        </Notice>
      </div>
    </div>
  );
}
