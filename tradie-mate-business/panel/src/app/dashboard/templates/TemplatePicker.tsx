"use client";

import { useState } from "react";
import {
  ButtonLink,
  DashCard,
  DashboardNote,
  Eyebrow,
  Pill,
  StatusText,
  TextLink,
  cn,
  focusRing,
} from "@tradiemate/ui";
import { PACKS, isFreePack, packTierLabel, type TemplatePack } from "../../../components/site-editor/packs";

export function TemplatePicker() {
  const [current, setCurrent] = useState(PACKS[0]);

  return (
    <div className="mt-7 space-y-5">
      <fieldset>
        <legend className="sr-only">Starting template</legend>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PACKS.map((pack: TemplatePack) => {
            const selected = current.id === pack.id;
            return (
              <label
                key={pack.id}
                className={cn(
                  "relative cursor-pointer rounded-tm-card border bg-tm-surface p-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-tm-cta",
                  selected ? "border-tm-cta" : "border-tm-hairline",
                )}
              >
                <input
                  className={`sr-only ${focusRing}`}
                  type="radio"
                  name="template"
                  checked={selected}
                  onChange={() => setCurrent(pack)}
                />
                <div
                  aria-hidden
                  className="h-24 rounded-tm-control"
                  style={{ background: `linear-gradient(135deg, ${pack.theme.brand}, ${pack.theme.dark})` }}
                />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-1">
                  <span className="text-tm-body font-semibold">{pack.name}</span>
                  <Pill tone="outline">{packTierLabel(pack.id)}</Pill>
                </div>
                <span className="mt-1 block text-[13px] text-tm-muted">
                  {pack.trade} · 8 pages
                </span>
                {selected ? (
                  <span className="mt-2 block"><StatusText>Selected</StatusText></span>
                ) : null}
              </label>
            );
          })}
        </div>
      </fieldset>

      <p className="text-tm-small text-tm-muted">
        More templates in the template store, from A$9 one-off. Try them free with your own content.{" "}
        <TextLink href="/dashboard/templates/store">Browse templates</TextLink>
      </p>

      <DashboardNote icon="window">
        {isFreePack(current.id)
          ? `${current.name} is free with your website add-on. Your words, photos and prices are filled in from your profile.`
          : `${current.name} is A$9 one-off. Try it free with your own content before you publish.`}{" "}
        <TextLink href={`/site-preview?pack=${current.id}`}>Preview {current.name}</TextLink>
      </DashboardNote>

      <DashCard className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <Eyebrow>FILLED IN FROM YOUR PROFILE</Eyebrow>
          <div className="flex flex-wrap gap-1.5">
            {["Dave's Plumbing", "3 licences", "4 photos", "12 reviews", "Brisbane, 25 km"].map((label) => (
              <Pill key={label} tone="outline">{label}</Pill>
            ))}
          </div>
        </div>
        <ButtonLink href={`/edit-site?pack=${current.id}`} size="sm">
          Continue with {current.name}
        </ButtonLink>
      </DashCard>
    </div>
  );
}
