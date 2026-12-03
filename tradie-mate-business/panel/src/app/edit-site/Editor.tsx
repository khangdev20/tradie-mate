"use client";

// Site editor: Puck drag-drop canvas built from the selected design template pack.
// Prototype only — "Publish" saves to localStorage, no API.
// Chrome follows design/SiteEditor.dc.html (ADR-0033): one 64px header with
// Overview back, business name, save status, Preview and Puck's publish action.
import "@measured/puck/puck.css";
import { Puck } from "@measured/puck";
import type { Data } from "@measured/puck";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ButtonLink, dashboardWorkspace } from "@tradiemate/ui";
import { createPuckConfig } from "../../components/site-editor/puck.config";
import {
  NOINDEX_PAGES,
  PAGE_KEYS,
  PAGE_LABELS,
  PACKS,
  getPack,
  packPagesToData,
  type PackPageKey,
  type PuckPageData,
} from "../../components/site-editor/packs";
import { usePanelSession } from "../panel-session";

type Pages = Record<PackPageKey, PuckPageData>;

const TAB_CLASS =
  "rounded-md px-3 py-1.5 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tm-cta";

function readSaved(orgId: string, packId: string): Pages | null {
  try {
    const saved = window.localStorage.getItem(`tm:site-editor:${orgId}:${packId}`);
    if (!saved) return null;
    return JSON.parse(saved) as Pages;
  } catch {
    return null;
  }
}

import { SampleDataTag } from "../../components/states";

export function Editor() {
  const { orgId } = usePanelSession();
  const [ready, setReady] = useState(false);
  const [packId, setPackId] = useState(PACKS[0].id);
  const [page, setPage] = useState<PackPageKey>("home");
  const [pages, setPages] = useState<Pages>(() => packPagesToData(PACKS[0]));
  const [saved, setSaved] = useState(false);
  const [published, setPublished] = useState(false);
  const [notice, setNotice] = useState("");

  const pack = getPack(packId);

  // Read ?pack and any saved draft after mount; Puck is client-only.
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("pack");
    const id = PACKS.some((item) => item.id === requested) ? (requested as string) : PACKS[0].id;
    setPages(readSaved(orgId, id) ?? packPagesToData(getPack(id)));
    setPackId(id);
    setPage("home");
    setReady(true);
  }, [orgId]);

  const config = useMemo(() => createPuckConfig(pack), [pack]);
  const data = pages[page] as unknown as Data;

  const remember = (next: Data) => {
    setPages((current) => ({ ...current, [page]: next as unknown as PuckPageData }));
    setSaved(false);
    setPublished(false);
  };

  const publish = (_next: Data) => {
    // Sample editor: publishing is disabled until the editor wiring spec/ADR lands.
    setNotice("Publishing is disabled — this editor shows sample data.");
  };

  const switchPack = useCallback((id: string) => {
    setPages(readSaved(orgId, id) ?? packPagesToData(getPack(id)));
    setPackId(id);
    setPage("home");
    setSaved(false);
    setPublished(false);
  }, [orgId]);

  const saveStatus = saved ? (published ? "Published" : "All changes saved") : "Saving…";

  const overrides = useMemo(() => ({
    header: ({ actions }: { actions: ReactNode }) => (
      <div className="flex min-h-16 shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-tm-hairline bg-tm-surface px-5 py-2">
        <ButtonLink href="/dashboard" variant="secondary" size="sm" icon="arrowLeft">Overview</ButtonLink>
        <span className="text-[15px] font-semibold">{dashboardWorkspace.name}</span>
        <span aria-live="polite" className="text-[13px] text-tm-muted">{saveStatus}</span>
        <SampleDataTag />
        {notice ? <span role="status" className="text-[13px] text-tm-warn-text">{notice}</span> : null}
        <label htmlFor="site-pack" className="ml-2 text-[13px] font-medium">Template</label>
        <select
          id="site-pack"
          value={packId}
          onChange={(event) => switchPack(event.target.value)}
          className="min-h-11 rounded-lg border border-tm-hairline bg-tm-surface px-3 text-[13px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tm-cta"
        >
          {PACKS.map((item) => (
            <option key={item.id} value={item.id}>{item.name} · {item.trade}</option>
          ))}
        </select>
        <div role="tablist" aria-label="Pages" className="flex flex-wrap gap-1">
          {PAGE_KEYS.map((key) => {
            const active = key === page;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => { setPage(key); setSaved(false); setPublished(false); }}
                className={`${TAB_CLASS} ${active ? "bg-tm-fill-button text-tm-ink" : "text-tm-muted hover:bg-tm-fill"}`}
              >
                {PAGE_LABELS[key]}
                {NOINDEX_PAGES.includes(key) ? <span className="sr-only"> (private link)</span> : null}
              </button>
            );
          })}
        </div>
        <div className="ml-auto flex items-center gap-3">
          <ButtonLink href="/dashboard/published" variant="secondary" size="sm">Preview</ButtonLink>
          {actions}
        </div>
      </div>
    ),
  }), [packId, page, saveStatus, switchPack]);

  if (!ready) {
    return (
      <main className="grid h-screen place-items-center">
        <p role="status" className="text-[14px] text-tm-muted">Loading the site editor…</p>
      </main>
    );
  }

  return (
    <div className="tm-editor flex h-screen flex-col">
      <div className="min-h-0 flex-1">
        <Puck
          key={`${packId}:${page}`}
          config={config}
          data={data}
          onChange={remember}
          onPublish={publish}
          overrides={overrides}
        />
      </div>
    </div>
  );
}