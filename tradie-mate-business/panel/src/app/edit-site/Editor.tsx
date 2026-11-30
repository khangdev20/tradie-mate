"use client";

// Site editor: Puck drag-drop canvas wired to the tradie website blocks.
// Prototype only — "Publish" saves to localStorage, no API.
import "@measured/puck/puck.css";
import { Puck } from "@measured/puck";
import { useCallback } from "react";
import { puckConfig, starterData, type Props } from "../../components/site-editor/puck.config";
import type { Data } from "@measured/puck";
import { usePanelSession } from "../panel-session";

/** Read the saved draft once (browser only); fall back to the starter page. */
function loadData(key: string): Data<Props> {
  if (typeof window === "undefined") return starterData;
  try {
    const saved = window.localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as Data<Props>) : starterData;
  } catch {
    return starterData;
  }
}

export function Editor() {
  const { orgId } = usePanelSession();
  const draftKey = `tm:site-editor:data:${orgId}`;
  // Puck renders client-side only, so reading localStorage at init is safe.
  const initial = loadData(draftKey);

  const onPublish = useCallback((next: Data) => {
    try {
      window.localStorage.setItem(draftKey, JSON.stringify(next));
    } catch {
      /* ignore quota errors in the prototype */
    }
  }, [draftKey]);

  return (
    <div className="h-screen">
      <Puck config={puckConfig} data={initial} onPublish={onPublish} />
    </div>
  );
}
