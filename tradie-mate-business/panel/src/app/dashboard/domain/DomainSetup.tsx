"use client";

import { useRef, useState } from "react";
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
import { useSites } from "../../../lib/queries/sites";
import { useDomains, useCreateDomain, useVerifyDomain, useSetPrimaryDomain, useRemoveDomain } from "../../../lib/queries/domains";
import { usePanelSession } from "../../panel-session";
import { ConfirmDialog } from "../../../components/confirm";
import { ErrorState, ForbiddenState, LoadingState, PlanMissingState } from "../../../components/states";
import { PanelApiError } from "../../../lib/api";
import type { Domain } from "../../../lib/api/domains";

const steps = ["Enter your domain", "Add two records", "We check it", "Live"];

const STATUS_TONE: Record<Domain["status"], StatusTone> = {
  pending: "neutral", verifying: "warning", active: "positive", error: "danger", removed: "neutral",
};
const STATUS_TEXT: Record<Domain["status"], string> = {
  pending: "Waiting for DNS", verifying: "Checking…", active: "Live", error: "Not verified", removed: "Removed",
};

type PendingAction = { kind: "create" | "primary" | "remove"; hostname?: string; domainId?: string } | null;

export function DomainSetup() {
  const session = usePanelSession();
  const sites = useSites();
  const siteId = sites.data?.sites[0]?.id;
  const domains = useDomains(siteId);
  const create = useCreateDomain();
  const verify = useVerifyDomain();
  const setPrimary = useSetPrimaryDomain();
  const remove = useRemoveDomain();

  const [hostname, setHostname] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingAction>(null);
  const intentKey = useRef("");

  if (session.role !== "owner") {
    return <div className="mt-6"><ForbiddenState message="Only the owner can manage domains." /></div>;
  }
  if (sites.isLoading || domains.isLoading) {
    return <div className="mt-6"><LoadingState label="Loading domains" /></div>;
  }
  if (sites.error) {
    return <div className="mt-6"><ErrorState message={sites.error.message} onRetry={() => sites.refetch()} /></div>;
  }
  if (domains.error) {
    if (domains.error instanceof PanelApiError && domains.error.code === "PLAN_MISSING") {
      return <div className="mt-6"><PlanMissingState plan="website" /></div>;
    }
    return <div className="mt-6"><ErrorState message={domains.error.message} onRetry={() => domains.refetch()} /></div>;
  }
  if (!siteId) {
    return <div className="mt-6"><ErrorState message="Create a site first, then add a domain." /></div>;
  }

  const items = (domains.data?.items ?? []).filter((d) => d.status !== "removed");
  const selected = items.find((d) => d.id === selectedId) ?? items[0];

  async function copy(name: string, value: string) {
    try { await navigator.clipboard.writeText(value); setCopied(name); } catch { setCopied(null); }
  }

  function open(action: NonNullable<PendingAction>) {
    intentKey.current = crypto.randomUUID();
    setPending(action);
  }

  function runPending() {
    if (!pending || !siteId) return;
    if (pending.kind === "create") {
      create.mutate({ siteId, hostname: pending.hostname ?? hostname, idempotencyKey: intentKey.current }, { onSuccess: () => { setPending(null); setHostname(""); } });
    } else if (pending.kind === "primary" && pending.domainId) {
      setPrimary.mutate({ siteId, domainId: pending.domainId }, { onSuccess: () => setPending(null) });
    } else if (pending.kind === "remove" && pending.domainId) {
      remove.mutate({ siteId, domainId: pending.domainId }, { onSuccess: () => setPending(null) });
    }
  }

  const verifyError = verify.error instanceof PanelApiError ? verify.error : null;
  const retryAfter = verifyError?.code === "RATE_LIMITED"
    ? (verifyError.details as { retryAfterSec?: number } | undefined)?.retryAfterSec
    : undefined;

  const stepIndex = !selected ? 0 : selected.status === "active" ? 3 : selected.status === "verifying" ? 2 : 1;
  const busy = create.isPending || verify.isPending || setPrimary.isPending || remove.isPending;

  return (
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(180px,270px)_minmax(0,700px)]">
      <ol aria-label="Domain setup steps" className="space-y-2">
        {steps.map((label, index) => {
          const done = index < stepIndex || selected?.status === "active";
          const current = index === stepIndex && selected?.status !== "active";
          return (
            <li key={label} aria-current={current ? "step" : undefined} className={cn("flex min-h-11 items-center gap-3", current ? "font-semibold" : "text-tm-muted")}>
              <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border text-[12px]", done ? "border-tm-cta bg-tm-cta text-tm-surface" : "border-tm-hairline-strong")}>{index + 1}</span>
              {label}{done ? <span className="sr-only">, complete</span> : null}
            </li>
          );
        })}
      </ol>
      <div className="min-w-0">
        {items.length === 0 ? (
          <DashCard className="p-6 sm:p-8">
            <CardHeading lead="You need to own it already. Most tradies buy one from a domain provider such as VentraIP or GoDaddy.">What is your web address?</CardHeading>
            <form className="mt-5" onSubmit={(event) => { event.preventDefault(); open({ kind: "create", hostname }); }}>
              <DashInput label="Domain" value={hostname} required autoComplete="off" onChange={(event) => setHostname(event.target.value)} />
              <div className="mt-5 flex flex-wrap gap-2"><Button type="submit" disabled={busy}>Continue</Button><ButtonLink href="/dashboard" variant="secondary">Back to overview</ButtonLink></div>
            </form>
            {create.error && <p role="alert" className="mt-4 text-[13px] text-tm-danger-text">{create.error.message}</p>}
          </DashCard>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Your domains">
              {items.map((d) => (
                <Button key={d.id} size="sm" variant={d.id === selected?.id ? "primary" : "secondary"} onClick={() => setSelectedId(d.id)}>
                  {d.hostname}
                </Button>
              ))}
              <Button size="sm" variant="outline" onClick={() => { setSelectedId(null); setHostname(""); }}>Add another</Button>
            </div>
            {selected ? (
              <DashCard>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <CardHeading lead={selected.status === "active" ? "This domain is live." : "Add these records where you bought the domain, then check."}>
                    {selected.hostname}
                  </CardHeading>
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium">
                    <StatusDot tone={STATUS_TONE[selected.status]} />{STATUS_TEXT[selected.status]}
                  </span>
                </div>
                <div className="mt-6">
                  <DashboardTable label="DNS records" columns={["Type", "Name", "Value", "Copy"].map((header) => ({ header }))}
                    rows={selected.dnsRecords.map((r) => [r.type, r.name, <code key="value">{r.value}</code>,
                      <Button key="copy" size="sm" variant="outline" aria-label={`Copy ${r.type} record`} onClick={() => void copy(r.name, r.value)}>
                        {copied === r.name ? "Copied" : "Copy"}
                      </Button>])} />
                </div>
                {selected.status === "error" && (
                  <p role="alert" className="mt-5 rounded-[12px] bg-tm-domain-warn-bg px-[18px] py-4 text-[14px] leading-[21px] text-tm-os-team-warn-text">
                    <strong className="font-semibold">We can&apos;t verify this domain yet.</strong> {selected.errorCode ?? "Check the records and try again."} DNS changes can take up to a few hours.
                  </p>
                )}
                {verifyError && (
                  <p role="alert" className="mt-4 text-[13px] text-tm-danger-text">
                    {verifyError.message}{retryAfter ? ` Try again in ${retryAfter}s.` : ""}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  {selected.status !== "active" && (
                    <Button onClick={() => verify.mutate({ siteId, domainId: selected.id })} disabled={verify.isPending}>
                      {verify.isPending ? "Checking…" : "Check records"}
                    </Button>
                  )}
                  {!selected.isPrimary && selected.status === "active" && (
                    <Button variant="secondary" disabled={busy} onClick={() => open({ kind: "primary", domainId: selected.id })}>Make primary</Button>
                  )}
                  <Button variant="secondary" disabled={busy} onClick={() => open({ kind: "remove", domainId: selected.id })}>Remove</Button>
                </div>
                {selected.status === "active" && (
                  <TornPanel className="mt-5">
                    <StatusText>DOMAIN LIVE</StatusText>
                    <h2 className="my-3 text-2xl font-semibold">{selected.hostname}</h2>
                    <p className="mt-3 text-tm-muted">The old TradieMate address now sends people to your domain.</p>
                  </TornPanel>
                )}
              </DashCard>
            ) : (
              <DashCard className="p-6 sm:p-8">
                <CardHeading lead="You need to own it already.">Add another domain</CardHeading>
                <form className="mt-5" onSubmit={(event) => { event.preventDefault(); open({ kind: "create", hostname }); }}>
                  <DashInput label="Domain" value={hostname} required autoComplete="off" onChange={(event) => setHostname(event.target.value)} />
                  <div className="mt-5 flex flex-wrap gap-2"><Button type="submit" disabled={busy}>Continue</Button></div>
                </form>
                {create.error && <p role="alert" className="mt-4 text-[13px] text-tm-danger-text">{create.error.message}</p>}
              </DashCard>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={!!pending}
        title={pending?.kind === "create" ? "Add this domain?" : pending?.kind === "primary" ? "Make this the primary domain?" : "Remove this domain?"}
        confirmLabel={pending?.kind === "create" ? "Add domain" : pending?.kind === "primary" ? "Make primary" : "Remove"}
        pending={busy}
        onCancel={() => setPending(null)}
        onConfirm={runPending}
      >
        {pending?.kind === "create" && <>We&apos;ll show the DNS records to add at your provider for <strong>{pending.hostname}</strong>. It is not live until verified.</>}
        {pending?.kind === "primary" && <>Visitors to your other domains will be sent to <strong>{selected?.hostname}</strong>.</>}
        {pending?.kind === "remove" && <>Visitors will no longer reach your site at <strong>{selected?.hostname}</strong>. The TradieMate address keeps working.</>}
      </ConfirmDialog>
    </div>
  );
}