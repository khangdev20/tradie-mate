"use client";

import { useEffect, useRef, useState } from "react";
import {
  CardHeading,
  DashCard,
  DashboardNote,
  DashboardPage,
  Eyebrow,
  LeaderRow,
  Photo,
  SampleAction,
  Segmented,
  TornPanel,
  Avatar,
  BackLink,
  Button,
  ButtonLink,
  Rating,
  cn,
} from "@tradiemate/ui";
import { editorHref } from "../_links";

const options = [{ value: "desktop", label: "Desktop" }, { value: "phone", label: "Phone" }] as const;
const services = [
  ["Hot water systems", "Repair or replace. From $180"], ["Blocked drains", "Camera and jetter. From $260"],
  ["Bathroom renovations", "Design to handover. Quote only"],
];
const work = [["sink", "Kitchen sink trap, Paddington"], ["bathroom", "Bathroom rough-in, Ashgrove"], ["drain", "Hot water swap, Milton"]] as const;

export function HarbourPreview({ purchase = false }: { purchase?: boolean }) {
  const [mode, setMode] = useState<"desktop" | "phone">("desktop");
  const [state, setState] = useState<"buy" | "draft" | "done">(purchase ? "buy" : "draft");
  const publishButton = useRef<HTMLButtonElement>(null);
  const completed = state === "done";

  return (
    <DashboardPage
      currentHref={purchase ? "/dashboard/templates/buy" : "/dashboard/templates/preview"}
      title={completed ? "Harbour, published" : "Previewing Harbour"}
      lead="A$9 one-off · plumbers and electricians"
      beforeHeader={<BackLink href="/dashboard/templates/store">Templates</BackLink>}
      actions={
        <>
          <Segmented options={[...options]} value={mode} onChange={setMode} label="Preview device" />
          {completed ? (
            <><ButtonLink href="/dashboard/published" size="sm" variant="secondary">View live site</ButtonLink><ButtonLink href={editorHref} size="sm">Back to editor</ButtonLink></>
          ) : purchase ? (
            <><ButtonLink href="/dashboard/templates/preview" size="sm" variant="secondary">Undo</ButtonLink><Button ref={publishButton} onClick={() => setState("buy")} size="sm">Publish</Button></>
          ) : (
            <><ButtonLink href="/dashboard/templates/store" size="sm" variant="secondary">Keep Local services</ButtonLink><ButtonLink href="/dashboard/templates/buy" size="sm">Use Harbour</ButtonLink></>
          )}
        </>
      }>
      <div className="mt-5">
        <DashboardNote icon="check" tone={completed ? "positive" : purchase ? "warning" : "neutral"}>
          {completed ? <span role="status"><strong className="font-semibold">Harbour is yours.</strong> Your sample site is live with it at davesplumbing.com.au. Receipt for dave@davesplumbing.com.au.</span>
            : purchase ? "Harbour is on your draft. Your live site still uses Local services until you publish."
              : "This is your own site in Harbour. Your words, photos, prices and brand colour are all kept. Nothing goes live until you publish."}
        </DashboardNote>
      </div>
      <div className={cn("mx-auto mt-4 overflow-hidden rounded-tm-card border border-tm-hairline bg-tm-surface", mode === "phone" ? "max-w-[390px]" : "max-w-[1100px]")}>
        <div className="bg-tm-workspace p-5 text-tm-surface sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 font-semibold"><Avatar name="Dave Plumbing" size={40} tone="soft" className="rounded-lg! bg-tm-surface! text-tm-workspace!" />Dave&apos;s Plumbing</p>
            {mode === "desktop" ? <p aria-hidden className="hidden gap-5 text-tm-small lg:flex"><span>Services</span><span>Our work</span><span>Reviews</span><span>Areas</span></p> : null}
            <SampleAction size="sm" variant="onForest" className="rounded-full!">Call 0412 555 019</SampleAction>
          </div>
          <div className={cn("mt-6 grid items-center gap-5", mode === "desktop" && "xl:grid-cols-[1.15fr_1fr]")}>
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-tm-surface/50 px-3 py-1 text-[13px]"><span aria-hidden className="size-2 rounded-full bg-tm-on-forest-icon" />Licensed plumber · QBC 1234567</p>
              <h2 className={cn("mt-3 text-3xl font-semibold leading-tight tracking-tight", mode === "desktop" && "xl:text-[42px]")}>Hot water, drains and bathrooms across Brisbane</h2>
              <p className="mt-3 max-w-prose text-tm-body">Fixed prices before we start. Same-day for leaks and blocked drains.</p>
              <div className="mt-4 flex flex-wrap gap-2"><SampleAction size="sm" variant="onForest" className="rounded-full!">Get a quote</SampleAction><SampleAction size="sm" variant="outlineOnForest" className="rounded-full!">Book a time</SampleAction></div>
            </div>
            <div className="relative">
              <Photo name="van" alt="" className={cn("rounded-tm-card", mode === "desktop" ? "h-[280px]" : "h-[174px]")} />
              <p className="absolute bottom-3 left-3 flex items-center gap-2 rounded-lg bg-tm-surface px-2 py-1 text-[12px] text-tm-ink"><Rating value={4.9} /> from 128 Google reviews</p>
            </div>
          </div>
        </div>
        <section aria-label="Services" className={cn("grid gap-3 p-5 sm:p-7", mode === "desktop" && "lg:grid-cols-3")}>
          {services.map(([title, description]) => <DashCard key={title} className="p-4"><CardHeading lead={description}>{title}</CardHeading></DashCard>)}
        </section>
        <section className="px-5 pb-6 sm:px-7">
          <CardHeading lead="From jobs finished in the app">Recent work</CardHeading>
          <div className={cn("mt-3 grid gap-3", mode === "desktop" && "sm:grid-cols-3")}>
            {work.map(([name, caption]) => <figure key={name}><Photo name={name} alt="" className="h-[120px] rounded-tm-control" /><figcaption className="mt-1 text-[13px]">{caption}</figcaption></figure>)}
          </div>
        </section>
      </div>
      {purchase && state === "buy" ? <PurchaseDialog onClose={(paid) => {
        setState(paid ? "done" : "draft");
        if (!paid) requestAnimationFrame(() => publishButton.current?.focus());
      }} /> : null}
    </DashboardPage>
  );
}

function PurchaseDialog({ onClose }: { onClose: (paid: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="harbour-purchase-title"
      onCancel={(event) => { event.preventDefault(); onClose(false); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-[440px] overflow-y-auto bg-transparent text-tm-ink backdrop:bg-tm-ink/45">
      <TornPanel>
        <Eyebrow>ONE-OFF PURCHASE</Eyebrow>
        <h2 id="harbour-purchase-title" className="mt-1 text-2xl font-semibold tracking-tight">Publish with Harbour</h2>
        <p className="mt-2 text-tm-small text-tm-muted">Harbour is a paid template. Buy it once and it stays with Dave&apos;s Plumbing, even if you switch away and back.</p>
        <div className="mt-3">
          <LeaderRow label="Harbour template" value="$9.00" /><LeaderRow label="Includes GST" value="$0.82" />
          <LeaderRow label="Total" value="A$9.00" strong className="mt-2 border-t border-tm-ink" />
        </div>
        <p className="mt-3 text-[13px] text-tm-muted">Paid to TradieMate, not taken from your customers&apos; payments. Changed your mind before publishing? We refund it.</p>
        <div className="mt-4 space-y-2">
          <Button fullWidth onClick={() => onClose(true)}>Pay A$9.00 and publish</Button>
          <Button fullWidth variant="secondary" onClick={() => onClose(false)}>Not now</Button>
        </div>
        <p className="mt-3 text-center text-[12px] text-tm-muted">Secure payment by Stripe. Card on file: Visa ending 4821</p>
      </TornPanel>
    </dialog>
  );
}
