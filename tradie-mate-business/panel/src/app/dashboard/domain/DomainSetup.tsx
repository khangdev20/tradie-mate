"use client";

import { useState } from "react";
import {
  CardHeading,
  DashCard,
  DashboardTable,
  DashInput,
  LeaderRow,
  TornPanel,
  Button,
  ButtonLink,
  StatusText,
  cn,
} from "@tradiemate/ui";

const steps = ["Enter your domain", "Add two records", "We check it", "Live"];
const records = [["A", "@", "203.0.113.10"], ["TXT", "_tradiemate", "tm-verify=7f3a9c21d5b8"]];
const checks = ["Records found", "Secure certificate (https) issued", "Site switched on"];
const liveChecks = ["Records found", "Certificate issued, https is on", "Site is live here"];

export function DomainSetup() {
  const [step, setStep] = useState(0);
  const [domain, setDomain] = useState("davesplumbing.com.au");
  const [copied, setCopied] = useState("");

  async function copy(record: string) {
    try {
      await navigator.clipboard.writeText(record);
      setCopied(`Copied ${record}`);
    } catch {
      setCopied("Select and copy the record from the table.");
    }
  }

  return (
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(180px,270px)_minmax(0,700px)]">
      <ol aria-label="Domain setup steps" className="space-y-2">
        {steps.map((label, index) => (
          <li key={label} aria-current={step === index ? "step" : undefined} className={cn("flex min-h-11 items-center gap-3", step === index ? "font-semibold" : "text-tm-muted")}>
            <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border text-[12px]", step > index ? "border-tm-cta bg-tm-cta text-tm-surface" : "border-tm-hairline-strong")}>{index + 1}</span>
            {label}{step > index ? <span className="sr-only">, complete</span> : null}
          </li>
        ))}
      </ol>
      <div className="min-w-0">
        {step === 0 ? (
          <>
            <DashCard className="p-6 sm:p-8">
              <CardHeading lead="You need to own it already. Most tradies buy one from a domain provider such as VentraIP or GoDaddy.">What is your web address?</CardHeading>
              <form className="mt-5" onSubmit={(event) => { event.preventDefault(); setStep(1); }}>
                <DashInput label="Domain" value={domain} required autoComplete="off" onChange={(event) => setDomain(event.target.value)} />
                <div className="mt-5 flex flex-wrap gap-2"><Button type="submit">Continue</Button><ButtonLink href="/dashboard" variant="secondary">Back to overview</ButtonLink></div>
              </form>
            </DashCard>
            <p className="mt-4 text-tm-small text-tm-muted">Not ready? Your site keeps working on daves-plumbing.tradiemate.site.</p>
          </>
        ) : step === 1 ? (
          <DashCard>
            <CardHeading lead="Open your domain provider, find DNS settings, and add them as shown. It takes about 2 minutes.">Add these two records where you bought {domain}</CardHeading>
            <div className="mt-6">
              <DashboardTable label="Sample DNS records" columns={["Type", "Name", "Value", "Copy"].map((header) => ({ header }))}
                rows={records.map(([type, name, value]) => [type, name, <code key="value">{value}</code>, <Button key="copy" size="sm" variant="outline" aria-label={`Copy ${type} record`} onClick={() => void copy(value)}>Copy</Button>])} />
              <p role="status" className="mt-2 text-[13px] text-tm-muted">{copied}</p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2"><Button onClick={() => setStep(2)}>Check records</Button><Button variant="secondary" onClick={() => setStep(0)}>Change domain</Button></div>
          </DashCard>
        ) : step === 2 ? (
          <DashCard>
            <CardHeading>Checking {domain}</CardHeading>
            <p className="mt-2 text-tm-muted">Sample check results</p>
            {checks.map((check) => <LeaderRow key={check} label={check} value={<StatusText>Done</StatusText>} />)}
            <Button className="mt-4" onClick={() => setStep(3)}>Continue</Button>
          </DashCard>
        ) : (
          <>
            <TornPanel>
              <StatusText>DOMAIN LIVE</StatusText>
              <h2 className="my-3 text-2xl font-semibold">{domain}</h2>
              {liveChecks.map((check) => <p key={check} className="py-1"><StatusText>{check}</StatusText></p>)}
              <p className="mt-3 text-tm-muted">The old TradieMate address now sends people to your domain.</p>
            </TornPanel>
            <div className="mt-5 flex flex-wrap gap-2"><ButtonLink href="/dashboard/published">Open {domain}</ButtonLink><ButtonLink href="/dashboard" variant="secondary">Back to overview</ButtonLink></div>
          </>
        )}
      </div>
    </div>
  );
}
