"use client";

// Request-a-booking screen — prototype UI only (no API wiring).
// Design: design/Book.dc.html. Built from src/components/ds.
import { useState } from "react";
import {
  Avatar,
  Button,
  ChipGroup,
  Checkbox,
  PhoneInput,
  TextInput,
  Textarea,
} from "@/components/ds";

type When = "today" | "tomorrow" | "week";
type Time = "morning" | "afternoon" | "any";

export function BookScreen() {
  const [when, setWhen] = useState<When>("tomorrow");
  const [time, setTime] = useState<Time>("morning");
  const [agreed, setAgreed] = useState(false);

  return (
    <form
      className="flex flex-1 flex-col gap-5"
      onSubmit={(e) => e.preventDefault()}
    >
      <div className="flex items-center gap-3">
        <Avatar name="Dave Nguyen" size={48} />
        <div>
          <p className="text-tm-body font-semibold">Dave Nguyen</p>
          <p className="text-[14px] text-tm-muted">Plumber · Paddington · From $95/hr</p>
        </div>
      </div>

      <Textarea label="What needs doing?" placeholder="e.g. Kitchen sink is blocked" />

      <TextInput label="Suburb" defaultValue="Paddington QLD" />

      <ChipGroup
        label="When suits you?"
        options={[
          { value: "today", label: "Today" },
          { value: "tomorrow", label: "Tomorrow" },
          { value: "week", label: "This week" },
        ]}
        value={when}
        onChange={setWhen}
      />

      <ChipGroup
        label="Time"
        options={[
          { value: "morning", label: "Morning" },
          { value: "afternoon", label: "Afternoon" },
          { value: "any", label: "Anytime" },
        ]}
        value={time}
        onChange={setTime}
      />

      <PhoneInput label="Your mobile" placeholder="4__ ___ ___" />

      <Checkbox checked={agreed} onChange={(e) => setAgreed(e.target.checked)}>
        I understand TradieMate only connects me with an independent tradie. TradieMate doesn&apos;t employ, manage or
        guarantee the tradie and can&apos;t resolve problems between us. I&apos;ll agree the work and price directly with
        the tradie.
      </Checkbox>

      <div className="mt-auto pt-4">
        <Button type="submit" size="lg" fullWidth disabled={!agreed}>
          Send request
        </Button>
        <p className="mt-2.5 text-center text-tm-caption text-tm-muted">
          Dave replies with a quote. You pay Dave directly, not TradieMate.
        </p>
      </div>
    </form>
  );
}
