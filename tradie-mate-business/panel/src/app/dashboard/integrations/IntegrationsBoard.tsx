"use client";

import { useEffect, useRef, useState } from "react";
import { Button, DashCard, Icon, StatusDot } from "@tradiemate/ui";
import { integrations, type IntegrationSample } from "../_data/integrations";

export function IntegrationsBoard() {
  const [items, setItems] = useState<IntegrationSample[]>(() => integrations.map((item) => ({ ...item })));
  const [busy, setBusy] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function toggle(key: string) {
    const item = items.find((entry) => entry.key === key);
    if (!item || busy) return;
    if (item.connected) {
      setItems((current) => current.map((entry) => entry.key === key ? { ...entry, connected: false, detail: undefined } : entry));
      return;
    }
    setBusy(key);
    timer.current = setTimeout(() => {
      setItems((current) => current.map((entry) => entry.key === key ? { ...entry, connected: true, detail: "Connected just now" } : entry));
      setBusy(null);
    }, 900);
  }

  return (
    <div className="mt-[26px] grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <DashCard key={item.key} as="article" className="flex min-h-[196px] flex-col items-start">
          <div className="flex w-full items-center gap-3">
            <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-tm-surface"><Icon name={item.icon} size={22} /></span>
            <h2 className="min-w-0 flex-1 font-semibold">{item.name}</h2>
            {item.connected ? (
              <span className="inline-flex shrink-0 items-center gap-[7px] text-[13px] font-medium text-tm-cta">
                <StatusDot tone="positive" />
                Connected
              </span>
            ) : null}
            {item.later ? (
              <span className="shrink-0 rounded-full bg-tm-hairline px-2.5 py-1 text-[11px] font-semibold tracking-[0.6px] text-tm-muted">LATER</span>
            ) : null}
          </div>
          <div className="mt-3 flex-1 text-[13px] leading-5 text-tm-muted">
            {item.description}
            {item.detail ? <p className="mt-1.5 text-tm-ink">{item.detail}</p> : null}
          </div>
          {item.locked ? (
            <p className="mt-3 text-[13px] text-tm-muted">Needed for payments. Change the bank account in Settings.</p>
          ) : item.later ? null : (
            <Button
              size="sm"
              variant={item.connected ? "secondary" : "outline"}
              className="mt-3.5"
              disabled={busy === item.key}
              aria-busy={busy === item.key || undefined}
              onClick={() => toggle(item.key)}
            >
              {busy === item.key ? "Connecting…" : item.connected ? "Disconnect" : `Connect ${item.name.split(" ")[0]}`}
            </Button>
          )}
        </DashCard>
      ))}
    </div>
  );
}