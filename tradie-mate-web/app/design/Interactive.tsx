"use client";

import { useState } from "react";
import {
  Avatar,
  Button,
  ButtonLink,
  Card,
  ChipGroup,
  FilterChip,
  MapPin,
  ProgressSteps,
  RadioList,
  SearchBar,
  SearchField,
  TradieResult,
  UploadRow,
} from "@/components/ds";

export function InteractiveDemos() {
  const [when, setWhen] = useState<"today" | "tomorrow" | "week">("today");
  const [time, setTime] = useState<"morning" | "afternoon" | "any" | null>(null);
  const [filters, setFilters] = useState({ today: true, emergency: false, checked: true, cheap: false });
  const [pay, setPay] = useState<"card" | "apple" | "payid">("card");
  const [step, setStep] = useState(1);
  const steps = ["Create your account", "Your business", "Licences and insurance", "Get paid"];

  return (
    <div className="flex flex-col gap-12">
      <div className="flex flex-col gap-6">
        <h3 className="text-tm-h3">Choices</h3>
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
        <div role="group" aria-label="Filters" className="flex flex-wrap gap-2">
          <FilterChip pressed={filters.today} onPressedChange={(v) => setFilters({ ...filters, today: v })}>
            Available today
          </FilterChip>
          <FilterChip pressed={filters.emergency} onPressedChange={(v) => setFilters({ ...filters, emergency: v })}>
            Emergency callouts
          </FilterChip>
          <FilterChip pressed={filters.checked} onPressedChange={(v) => setFilters({ ...filters, checked: v })}>
            Documents checked
          </FilterChip>
          <FilterChip pressed={filters.cheap} onPressedChange={(v) => setFilters({ ...filters, cheap: v })}>
            Under $120/hr
          </FilterChip>
        </div>
        <RadioList
          label="Pay with"
          className="max-w-[420px]"
          options={[
            { value: "card", label: "Card", icon: "card" },
            { value: "apple", label: "Apple Pay", icon: "phone" },
            { value: "payid", label: "PayID", description: "Pay from any Australian bank", icon: "bank" },
          ]}
          value={pay}
          onChange={setPay}
        />
      </div>

      <div className="flex flex-col gap-6">
        <h3 className="text-tm-h3">Search</h3>
        <SearchBar label="Find a tradie" onSubmit={(e) => e.preventDefault()}>
          <SearchField label="Trade" defaultValue="Plumber" />
          <SearchField label="Address or suburb" defaultValue="Paddington QLD" />
          <SearchField label="When" defaultValue="This week" />
        </SearchBar>
        <Card tone="surface" shape="compact" className="p-0! overflow-hidden border border-tm-hairline">
          <ul aria-label="Search results">
            <TradieResult
              selected
              avatar={<Avatar name="Dave Nguyen" />}
              name="Dave Nguyen"
              rate="$95/hr"
              trade="Plumber · Paddington"
              distance="3 km · about 8 min away"
              trust="Documents checked 12 Nov · replies within 1 hr"
              actions={
                <>
                  <ButtonLink href="#" variant="secondary" size="sm">
                    View profile
                  </ButtonLink>
                  <ButtonLink href="#" size="sm">
                    Book
                  </ButtonLink>
                </>
              }
            />
            <TradieResult
              avatar={<Avatar name="Mia Chen" />}
              name="Mia Chen"
              rate="$110/hr"
              trade="Electrician · Milton"
              distance="4 km · about 11 min away"
              trust="Documents checked 12 Nov · replies within 2 hr"
            />
          </ul>
        </Card>
        <div className="flex gap-4">
          <MapPin label="$95" selected />
          <MapPin label="$110" />
        </div>
      </div>

      <div className="flex flex-col gap-6">
        <h3 className="text-tm-h3">Sign-up flow</h3>
        <ProgressSteps steps={steps} current={step} />
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
            Back
          </Button>
          <Button size="sm" disabled={step === steps.length - 1} onClick={() => setStep((s) => s + 1)}>
            Next step
          </Button>
        </div>
        <ul aria-label="Documents" className="max-w-[560px] border-t border-tm-hairline">
          <UploadRow title="Trade licence" hint="QBCC or state equivalent" status={{ label: "Checked", tone: "positive" }} />
          <UploadRow title="Public liability insurance" hint="Certificate of currency" onUpload={() => {}} />
          <UploadRow title="White Card" hint="Construction induction card" status={{ label: "Reviewing", tone: "warning" }} />
        </ul>
      </div>
    </div>
  );
}
