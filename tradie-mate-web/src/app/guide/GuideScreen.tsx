"use client";

// Customer onboarding guide — prototype UI only (no API wiring).
// Design: design/Guide.dc.html. Built from src/components/ds.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink, Card, ProgressSteps, StatusText } from "@/components/ds";

interface Step {
  title: string;
  body: string;
  sampleTitle: string;
  sampleMeta: string;
  action: { label: string; kind: "pending" | "primary" };
}

const STEPS: Step[] = [
  {
    title: "Your quotes and invoices, here",
    body: "Whenever Jake sends you a quote or invoice, it shows up here. No more hunting through texts and emails.",
    sampleTitle: "Blocked drain, Kitchen",
    sampleMeta: "Invoice · $286.00 incl. GST",
    action: { label: "Awaiting payment", kind: "pending" },
  },
  {
    title: "Pay in a tap",
    body: "Pay by card, Apple Pay or PayID. The money goes straight to Jake and you get a receipt.",
    sampleTitle: "$286.00",
    sampleMeta: "Blocked drain, Kitchen",
    action: { label: "Pay now", kind: "primary" },
  },
  {
    title: "Book again, see him arrive",
    body: "Need Jake back? Pick a time. On the day you can watch him arrive, live.",
    sampleTitle: "Jake is on his way",
    sampleMeta: "Arriving in 8 min",
    action: { label: "Track", kind: "primary" },
  },
];

const LABELS = ["Quotes and invoices", "Pay in a tap", "Book again"];

export function GuideScreen() {
  const router = useRouter();
  const [i, setI] = useState(0);
  const step = STEPS[i]!;
  const last = i === STEPS.length - 1;

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex items-center justify-between">
        <ProgressSteps steps={LABELS} current={i} className="min-w-0 flex-1" />
        <ButtonLink href="/home" variant="text" className="ml-4 shrink-0">
          Skip
        </ButtonLink>
      </div>

      <h1 className="mt-9 text-[36px] leading-[1.17] font-semibold tracking-[-1px]">{step.title}</h1>
      <p className="mt-2.5 text-tm-body text-tm-muted">{step.body}</p>

      <Card tone="fill" shape="panel" className="mt-8 gap-0">
        <p className="text-tm-caption text-tm-subtle">Example</p>
        <div className="mt-2.5 flex items-center justify-between gap-4">
          <div>
            <p className="text-tm-body font-medium">{step.sampleTitle}</p>
            <p className="mt-0.5 text-[14px] text-tm-muted">{step.sampleMeta}</p>
          </div>
          {step.action.kind === "pending" ? (
            <StatusText tone="warning">{step.action.label}</StatusText>
          ) : (
            <span className="inline-flex min-h-11 items-center rounded-full bg-tm-cta px-5 text-tm-small font-medium text-white">
              {step.action.label}
            </span>
          )}
        </div>
      </Card>

      <div className="mt-auto flex flex-col gap-2.5 pt-10">
        <Button
          size="lg"
          fullWidth
          onClick={() => (last ? router.push("/home") : setI((n) => n + 1))}
        >
          {last ? "See my jobs" : "Next"}
        </Button>
        {i > 0 ? (
          <Button size="lg" variant="secondary" fullWidth onClick={() => setI((n) => n - 1)}>
            Back
          </Button>
        ) : null}
      </div>
    </div>
  );
}
