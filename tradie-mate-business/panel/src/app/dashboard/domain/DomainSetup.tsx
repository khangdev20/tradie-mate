"use client";

import { useEffect, useRef, useState } from "react";
import {
  CardHeading,
  DashCard,
  DashboardTable,
  DashInput,
  StatusDot,
  TornPanel,
  Button,
  ButtonLink,
  StatusText,
  cn,
  type StatusTone,
} from "@tradiemate/ui";

const steps = ["Enter your domain", "Add two records", "We check it", "Live"];
const records = [["A", "@", "203.0.113.10"], ["TXT", "_tradiemate", "tm-verify=7f3a9c21d5b8"]];
const checks = ["Records found", "Secure certificate (https) issued", "Site switched on"];
const liveChecks = ["Records found", "Certificate issued, https is on", "Site is live here"];

type Stage = "enter" | "records" | "checking" | "live";
type CheckState = "waiting" | "doing" | "ok" | "bad";
const CHECK_LABEL: Record<CheckState, string> = { waiting: "Waiting", doing: "Checking…", ok: "Done", bad: "Not found" };
const CHECK_TONE: Record<CheckState, StatusTone> = { waiting: "neutral", doing: "warning", ok: "positive", bad: "danger" };

export function DomainSetup() {
  const [stage, setStage] = useState<Stage>("enter");
  const [error, setError] = useState(false);
  const [domain, setDomain] = useState("davesplumbing.com.au");
  const [copied, setCopied] = useState<string | null>(null);
  const [checkState, setCheckState] = useState<CheckState[]>(["waiting", "waiting", "waiting"]);
  const tries = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);

  function later(fn: () => void, ms: number) {
    timers.current.push(setTimeout(fn, ms));
  }

  async function copy(name: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(name);
    } catch {
      setCopied(null);
    }
  }

  function runCheck() {
    tries.current += 1;
    const failFirst = tries.current === 1;
    setError(false);
    setStage("checking");
    setCheckState(["doing", "waiting", "waiting"]);
    later(() => {
      if (failFirst) {
        setCheckState(["bad", "waiting", "waiting"]);
        later(() => { setStage("records"); setError(true); }, 700);
        return;
      }
      setCheckState(["ok", "doing", "waiting"]);
      later(() => {
        setCheckState(["ok", "ok", "doing"]);
        later(() => {
          setCheckState(["ok", "ok", "ok"]);
          later(() => setStage("live"), 600);
        }, 800);
      }, 900);
    }, 900);
  }

  const stepIndex = stage === "enter" ? 0 : stage === "checking" ? 2 : stage === "live" ? 3 : 1;

  return (
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(180px,270px)_minmax(0,700px)]">
      <ol aria-label="Domain setup steps" className="space-y-2">
        {steps.map((label, index) => {
          const done = index < stepIndex || stage === "live";
          const current = index === stepIndex && stage !== "live";
          return (
            <li key={label} aria-current={current ? "step" : undefined} className={cn("flex min-h-11 items-center gap-3", current ? "font-semibold" : "text-tm-muted")}>
              <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border text-[12px]", done ? "border-tm-cta bg-tm-cta text-tm-surface" : "border-tm-hairline-strong")}>{index + 1}</span>
              {label}{done ? <span className="sr-only">, complete</span> : null}
            </li>
          );
        })}
      </ol>
      <div className="min-w-0">
        {stage === "enter" ? (
          <>
            <DashCard className="p-6 sm:p-8">
              <CardHeading lead="You need to own it already. Most tradies buy one from a domain provider such as VentraIP or GoDaddy.">What is your web address?</CardHeading>
              <form className="mt-5" onSubmit={(event) => { event.preventDefault(); setStage("records"); }}>
                <DashInput label="Domain" value={domain} required autoComplete="off" onChange={(event) => setDomain(event.target.value)} />
                <div className="mt-5 flex flex-wrap gap-2"><Button type="submit">Continue</Button><ButtonLink href="/dashboard" variant="secondary">Back to overview</ButtonLink></div>
              </form>
            </DashCard>
            <p className="mt-4 text-tm-small text-tm-muted">Not ready? Your site keeps working on daves-plumbing.tradiemate.site.</p>
          </>
        ) : stage === "records" ? (
          <DashCard>
            <CardHeading lead="Open your domain provider, find DNS settings, and add them as shown. It takes about 2 minutes.">Add these two records where you bought {domain}</CardHeading>
            <div className="mt-6">
              <DashboardTable label="Sample DNS records" columns={["Type", "Name", "Value", "Copy"].map((header) => ({ header }))}
                rows={records.map(([type, name, value]) => [type, name, <code key="value">{value}</code>,
                  <Button key="copy" size="sm" variant="outline" aria-label={`Copy ${type} record`} onClick={() => void copy(name, value)}>
                    {copied === name ? "Copied" : "Copy"}
                  </Button>])} />
            </div>
            {error ? (
              <p role="alert" className="mt-5 rounded-[12px] bg-tm-domain-warn-bg px-[18px] py-4 text-[14px] leading-[21px] text-tm-os-team-warn-text">
                <strong className="font-semibold">We can&apos;t see the TXT record yet.</strong> DNS changes can take up to a few hours. Check the record name has no extra spaces, then try again.
              </p>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-2"><Button onClick={runCheck}>Check records</Button><Button variant="secondary" onClick={() => { setStage("enter"); setError(false); }}>Change domain</Button></div>
          </DashCard>
        ) : stage === "checking" ? (
          <DashCard>
            <CardHeading>Checking {domain}</CardHeading>
            <ul className="mt-4" aria-label="Domain checks">
              {checks.map((check, index) => (
                <li key={check} className="flex min-h-11 items-center gap-3 border-b border-tm-hairline py-2 text-tm-small last:border-b-0">
                  <StatusDot tone={CHECK_TONE[checkState[index] ?? "waiting"]} />
                  <span className="flex-1">{check}</span>
                  <span aria-live="polite" className={cn(checkState[index] === "bad" ? "text-tm-danger-text" : "text-tm-muted")}>{CHECK_LABEL[checkState[index] ?? "waiting"]}</span>
                </li>
              ))}
            </ul>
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