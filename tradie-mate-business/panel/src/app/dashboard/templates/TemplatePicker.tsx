"use client";

import { useState } from "react";
import {
  DashCard,
  DashboardNote,
  Eyebrow,
  TemplateThumbnail,
  TextLink,
  type ThumbnailKind,
  ButtonLink,
  Pill,
  StatusText,
  focusRing,
} from "@tradiemate/ui";
import { editorHref } from "../_links";

const starters: { id: ThumbnailKind; name: string; description: string }[] = [
  { id: "clean", name: "Clean", description: "Plain and quick to read. Good for most trades." },
  { id: "photo", name: "Photo first", description: "A big photo of your work up top. Good for carpenters and builders." },
  { id: "local", name: "Local services", description: "Lists what you do and where, so Google finds you. Good for plumbers and sparkies." },
];

export function TemplatePicker() {
  const [current, setCurrent] = useState(starters[0]!);
  return (
    <div className="mt-7 space-y-5">
      <fieldset>
        <legend className="sr-only">Starting template</legend>
        <div className="grid gap-4 lg:grid-cols-3">
          {starters.map((template) => (
            <label key={template.id} className={`relative cursor-pointer rounded-tm-card border bg-tm-surface p-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-tm-cta ${current.id === template.id ? "border-tm-cta" : "border-tm-hairline"}`}>
              <input className={`sr-only ${focusRing}`} type="radio" name="template" checked={current.id === template.id} onChange={() => setCurrent(template)} />
              <TemplateThumbnail kind={template.id} />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-1">
                <span className="text-tm-body font-semibold">{template.name}</span>
                {current.id === template.id ? <StatusText>Selected</StatusText> : null}
              </div>
              <span className="mt-1 block text-[13px] text-tm-muted">{template.description}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <DashboardNote icon="window">
        5 more templates in the template store, from A$9 one-off. Try them free with your own content. <TextLink href="/dashboard/templates/store">Browse templates</TextLink>
      </DashboardNote>
      <DashCard className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <Eyebrow>FILLED IN FROM YOUR PROFILE</Eyebrow>
          <div className="flex flex-wrap gap-1.5">
            {["Dave's Plumbing", "3 licences", "4 photos", "12 reviews", "Brisbane, 25 km"].map((label) => <Pill key={label} tone="outline">{label}</Pill>)}
          </div>
        </div>
        <ButtonLink href={editorHref} size="sm">Continue with {current.name}</ButtonLink>
      </DashCard>
    </div>
  );
}
