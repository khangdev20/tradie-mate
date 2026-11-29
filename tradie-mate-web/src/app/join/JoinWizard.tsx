"use client";

// Tradie sign-up wizard — prototype UI only (no API wiring).
// Design: design/Join.dc.html. Built from src/components/ds.
import { useState } from "react";
import {
  Button,
  ButtonLink,
  ChipGroup,
  Icon,
  ListGroup,
  Notice,
  PhoneInput,
  ProgressSteps,
  TextInput,
  UploadRow,
} from "@/components/ds";

type Trade = "plumber" | "electrician" | "carpenter" | "gas" | "other";
type DocKey = "licence" | "insurance" | "white";

const STEP_LABELS = ["Create your account", "Your business", "Licences and insurance", "Get paid"];

export function JoinWizard() {
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const [trade, setTrade] = useState<Trade | null>(null);
  const [uploads, setUploads] = useState<Record<DocKey, boolean>>({
    licence: false,
    insurance: false,
    white: false,
  });

  if (done) {
    return (
      <div className="flex flex-col items-center text-center">
        <span aria-hidden className="inline-flex size-28 items-center justify-center rounded-full bg-tm-cta text-white">
          <Icon name="check" size={52} strokeWidth={2} />
        </span>
        <h2 className="mt-7 text-[32px] font-semibold tracking-[-0.5px]">You&apos;re in</h2>
        <p className="mt-2.5 text-tm-body text-tm-muted">Next: invite your first customers.</p>
        <div className="mt-8 w-full">
          <Button size="lg" fullWidth>
            Invite customers
          </Button>
          <Button size="lg" variant="secondary" fullWidth className="mt-2.5">
            Get the app
          </Button>
        </div>
      </div>
    );
  }

  const docRows: Array<{ key: DocKey; title: string; hint: string }> = [
    { key: "licence", title: "Trade licence", hint: "QBCC or state equivalent" },
    { key: "insurance", title: "Public liability insurance", hint: "Certificate of currency" },
    { key: "white", title: "White Card", hint: "Construction induction card" },
  ];

  return (
    <div>
      <ProgressSteps steps={STEP_LABELS} current={step} />

      <div className="mt-7">
        {step === 0 && (
          <div className="flex flex-col gap-[18px]">
            <PhoneInput label="Mobile" placeholder="400 000 000" />
            <TextInput label="Email" type="email" placeholder="you@example.com" />
            <p className="text-[13px] leading-[19px] text-tm-muted">
              You stay an independent business. TradieMate doesn&apos;t employ you, assign jobs or guarantee work. We
              provide the tools.
            </p>
          </div>
        )}

        {step === 1 && (
          <div className="flex flex-col gap-[18px]">
            <TextInput label="Business name" placeholder="Smith Plumbing Co" />
            <TextInput label="ABN" inputMode="numeric" placeholder="11 digits" />
            <ChipGroup
              label="Trade"
              options={[
                { value: "plumber", label: "Plumber" },
                { value: "electrician", label: "Electrician" },
                { value: "carpenter", label: "Carpenter" },
                { value: "gas", label: "Gas fitter" },
                { value: "other", label: "Other" },
              ]}
              value={trade}
              onChange={setTrade}
            />
            <TextInput label="Service area" defaultValue="Brisbane, 25 km" />
          </div>
        )}

        {step === 2 && (
          <div>
            <ListGroup label="Documents to upload">
              {docRows.map((d) => (
                <UploadRow
                  key={d.key}
                  title={d.title}
                  hint={d.hint}
                  status={uploads[d.key] ? { label: "Uploaded", tone: "positive" } : undefined}
                  actionLabel={`Upload ${d.title}`}
                  onUpload={() => setUploads((u) => ({ ...u, [d.key]: true }))}
                />
              ))}
            </ListGroup>
            <p className="mt-4 text-[13px] text-tm-muted">We check these within 1 to 2 business days.</p>
          </div>
        )}

        {step === 3 && (
          <div className="flex flex-col gap-[18px]">
            <p className="text-tm-body leading-6">
              Connect your bank so customer payments go straight to you. TradieMate never holds your money.
            </p>
            <Button size="lg" variant="secondary" fullWidth icon="bank">
              Connect bank with Stripe
            </Button>
            <Notice icon="lock">TradieMate never holds your money. Payments are handled by Stripe.</Notice>
          </div>
        )}
      </div>

      <div className="mt-7">
        <Button size="lg" fullWidth onClick={() => (step < 3 ? setStep((s) => s + 1) : setDone(true))}>
          {step === 3 ? "Finish" : "Continue"}
        </Button>
        {step > 0 ? (
          <Button variant="text" fullWidth className="mt-2" onClick={() => setStep((s) => s - 1)}>
            Back
          </Button>
        ) : null}
      </div>

      <p className="mt-6 text-center text-[13px] text-tm-muted">
        Already set up? <ButtonLink href="/home" variant="text">Open your dashboard</ButtonLink>
      </p>
    </div>
  );
}
