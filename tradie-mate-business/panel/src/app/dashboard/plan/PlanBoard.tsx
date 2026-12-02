"use client";

import { useState } from "react";
import { Button, DashCard, Eyebrow, Icon, LeaderRow } from "@tradiemate/ui";
import { addOnBenefits, removeEffects } from "../_data/plan";

export function PlanBoard() {
  const [on, setOn] = useState(true);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="mt-8 grid items-start gap-7 xl:grid-cols-[minmax(0,440px)_minmax(0,1fr)] xl:gap-12">
      <div className="rounded-tm-os-card border border-tm-os-line bg-tm-surface px-7 pt-6 pb-[22px]">
        <div className="flex items-baseline justify-between gap-2 border-b border-dashed border-tm-hairline-strong pb-3">
          <Eyebrow>YOUR PLAN</Eyebrow>
          <p className="text-[13px] text-tm-muted">Next bill 1 Dec</p>
        </div>
        <div className="pt-2">
          <LeaderRow label="TradieMate Solo" value="$19.00" />
          {on ? <LeaderRow label="Website add-on" value="$15.00" /> : <p className="py-1.5 text-[13px] text-tm-muted">No website add-on</p>}
          <LeaderRow label="GST included" value={on ? "$3.09" : "$1.73"} />
          <LeaderRow label="Total a month" value={on ? "$34.00" : "$19.00"} strong />
        </div>
        <p className="mt-4 flex items-center gap-2.5 border-t border-dashed border-tm-hairline-strong pt-3.5 text-[13px] text-tm-muted">
          <Icon name="card" size={20} />
          Visa ending 4242
        </p>
      </div>
      {on ? (
        <section className="min-w-0">
          <h2 className="text-[15px]! font-semibold">If you remove the website</h2>
          <ul className="mt-2 border-t border-tm-hairline">
            {removeEffects.map(([title, description]) => (
              <li key={title} className="border-b border-tm-hairline py-3.5">
                <h3 className="text-[13px]! font-medium">{title}</h3>
                <p className="mt-0.5 text-[13px] leading-5 text-tm-muted">{description}</p>
              </li>
            ))}
          </ul>
          {confirm ? (
            <DashCard className="mt-6">
              <p className="text-[13px] leading-[22px]">Remove the website from your plan? It stops at the end of this billing period, 30 Nov.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button size="sm" className="border-tm-danger-text! bg-tm-danger-text! text-tm-surface!" onClick={() => { setOn(false); setConfirm(false); }}>Yes, remove it</Button>
                <Button size="sm" variant="secondary" onClick={() => setConfirm(false)}>Keep it</Button>
              </div>
            </DashCard>
          ) : (
            <Button size="sm" variant="secondary" className="mt-6 text-tm-danger-text!" onClick={() => setConfirm(true)}>Remove the website</Button>
          )}
        </section>
      ) : (
        <DashCard className="p-7!">
          <Eyebrow>WEBSITE ADD-ON</Eyebrow>
          <p className="mt-2 text-[20px] font-semibold tracking-[-0.2px]">$15 a month</p>
          <p className="mt-0.5 text-[13px] text-tm-muted">GST included. Cancel any time.</p>
          <ul className="mt-4 border-t border-dashed border-tm-hairline-strong">
            {addOnBenefits.map((benefit) => (
              <li key={benefit} className="flex min-h-11 items-center gap-3 border-b border-dashed border-tm-hairline-strong text-[13px]">
                <Icon name="check" size={20} className="shrink-0 text-tm-cta" />
                {benefit}
              </li>
            ))}
          </ul>
          <Button fullWidth size="sm" className="mt-5" onClick={() => setOn(true)}>Add the website</Button>
        </DashCard>
      )}
    </div>
  );
}