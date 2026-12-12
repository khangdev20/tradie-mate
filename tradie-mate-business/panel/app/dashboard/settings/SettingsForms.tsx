"use client";

import { useState } from "react";
import {
  Button,
  CardHeading,
  DashCard,
  DashInput,
  DashSwitch,
  DashTextarea,
  DashboardTable,
  Eyebrow,
  LeaderRow,
  SampleAction,
  Segmented,
} from "@tradiemate/ui";
import { usePanelSessionActions } from "../../panel-session";

const views = ["Business", "Website and Google", "Security and activity"].map((label) => ({ label, value: label }));
const terms = ["7 days", "14 days", "30 days"].map((label) => ({ label, value: label }));
const hours = [
  ["Mon to Fri", "7:00 am to 5:00 pm"], ["Saturday", "8:00 am to 12:00 pm"],
  ["Sunday", "Closed"], ["Emergency call-outs", "24 hours, extra charge"],
];
const activity = [
  ["Today 9:14 am", "Dave", "Published the website"], ["Today 8:40 am", "Minh", "Created INV 1052"],
  ["Yesterday", "Jess", "Sent quote to Tom Ridley"], ["Yesterday", "Dave", "Connected Xero"],
  ["Mon", "Dave", "Invited Luke Kelly as Tradie"], ["Mon", "Minh", "Uploaded plumbing licence"],
  ["Fri", "Dave", "Changed bank account"],
];

export function SettingsForms() {
  const { signOut, signingOut } = usePanelSessionActions();
  const [view, setView] = useState("Business");
  const [term, setTerm] = useState("14 days");
  const [gst, setGst] = useState(true);
  const [google, setGoogle] = useState(true);
  const [twoStep, setTwoStep] = useState(true);
  const [name, setName] = useState("Dave's Plumbing");
  const [abn, setAbn] = useState("51 824 753 556");
  const [address, setAddress] = useState("12 Latrobe Tce, Paddington QLD 4064");
  const [phone, setPhone] = useState("0412 345 678");
  const [email, setEmail] = useState("dave@davesplumbing.com.au");
  const [title, setTitle] = useState("Dave's Plumbing | Plumber in Paddington, Brisbane");
  const [description, setDescription] = useState("Licensed plumber for hot water, blocked drains and bathrooms across the inner west. Fixed quotes before work starts. Book online.");

  return (
    <div>
      <Segmented label="Settings sections" className="w-fit" options={views} value={view} onChange={setView} />
      {view === "Business" ? (
        <div className="mt-5 grid items-start gap-7 xl:grid-cols-[minmax(0,460px)_minmax(0,1fr)] xl:gap-10">
          <div className="space-y-4">
            <DashInput label="Business name" value={name} onChange={(event) => setName(event.target.value)} />
            <DashInput label="ABN" inputMode="numeric" value={abn} onChange={(event) => setAbn(event.target.value)} hint="Active on the ABN register. Registered for GST." />
            <DashInput label="Business address" value={address} onChange={(event) => setAddress(event.target.value)} />
            <DashInput label="Phone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
            <DashInput label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          <div className="space-y-4">
            <DashCard as="section">
              <Eyebrow className="mb-1">OPENING HOURS</Eyebrow>
              {hours.map(([label, value]) => <LeaderRow key={label} label={label} value={value} />)}
            </DashCard>
            <section>
              <CardHeading className="mb-2">Invoices</CardHeading>
              <p className="mb-2 text-[13px] text-tm-muted">Customers have to pay within</p>
              <Segmented label="Customers have to pay within" className="w-fit" options={terms} value={term} onChange={setTerm} />
              <div className="mt-4 border-t border-tm-hairline pt-2"><SettingSwitch label="Prices include GST" hint="GST is worked out for you on every invoice." checked={gst} onChange={setGst} /></div>
            </section>
          </div>
        </div>
      ) : view === "Website and Google" ? (
        <div className="mt-5 grid items-start gap-7 xl:grid-cols-2">
          <div className="space-y-4">
            <DashInput label="Page title" value={title} maxLength={60} hint={`${title.length} of 60`} onChange={(event) => setTitle(event.target.value)} />
            <DashTextarea label="Short description" value={description} rows={3} maxLength={160} hint={`${description.length} of 160`} onChange={(event) => setDescription(event.target.value)} />
            <SettingSwitch label="Let Google list my site" checked={google} onChange={setGoogle} hint="Turn off to keep the site private to people with the link." />
            <p className="text-[13px] text-tm-muted">We add your trade, suburbs and business details so Google can show your hours and area. Visitors are counted without cookies, so there is no banner to click.</p>
          </div>
          <div className="space-y-5">
            <div><Eyebrow className="mb-2">HOW IT LOOKS ON GOOGLE</Eyebrow><SearchPreview title={title} description={description} /></div>
            <div>
              <Eyebrow className="mb-2">WHEN SOMEONE SHARES IT</Eyebrow>
              <DashCard tone="outline" className="max-w-[360px] overflow-hidden bg-tm-surface! p-0!">
                <div aria-hidden className="h-[120px] bg-tm-track" />
                <div className="px-4 py-3">
                  <p className="text-[12px] text-tm-muted">davesplumbing.com.au</p>
                  <p className="mt-0.5 text-tm-body font-semibold">Dave&apos;s Plumbing</p>
                </div>
              </DashCard>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-5 grid items-start gap-6 xl:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
          <DashCard>
            <SettingSwitch label="Two-step sign-in" checked={twoStep} onChange={setTwoStep}
              hint="A code from an app or text, as well as the password. Required for owners and managers." />
            <section className="mt-4">
              <Eyebrow className="text-tm-muted!">WHERE YOU ARE SIGNED IN</Eyebrow>
              <ul className="mt-2.5 space-y-3 text-tm-small">
                <li className="flex items-start justify-between gap-2">
                  <div><p>This computer, Chrome</p><p className="text-[13px] text-tm-muted">Brisbane · now</p></div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-[13px] font-medium text-tm-cta">This one</span>
                    <Button size="sm" variant="text" className="min-w-11 text-tm-danger-text! motion-reduce:transition-none" aria-label="Sign out of this computer, Chrome" disabled={signingOut} onClick={() => { void signOut() }}>
                      {signingOut ? "Signing out…" : "Sign out"}
                    </Button>
                  </div>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <div><p>iPhone, TradieMate app</p><p className="text-[13px] text-tm-muted">Brisbane · 2 hours ago</p></div>
                  <SampleAction size="sm" variant="text" className="min-w-11 shrink-0 text-tm-danger-text! motion-reduce:transition-none" aria-label="Sign out of iPhone, TradieMate app">Sign out</SampleAction>
                </li>
              </ul>
            </section>
          </DashCard>
          <section className="min-w-0">
            <CardHeading className="mb-4" lead="Who did what, kept for 12 months">Activity</CardHeading>
            <DashboardTable label="Business activity" columns={["When", "Who", "What"].map((header) => ({ header }))} rows={activity} />
          </section>
        </div>
      )}
    </div>
  );
}

function SettingSwitch({ label, hint, checked, onChange }: {
  label: string; hint: string; checked: boolean; onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div><p className="font-medium">{label}</p><p className="text-[13px] text-tm-muted">{hint}</p></div>
      <DashSwitch label={label} checked={checked} onChange={onChange} />
    </div>
  );
}

function SearchPreview({ title, description }: { title: string; description: string }) {
  return (
    <DashCard tone="outline" className="bg-tm-surface! p-4">
      <p className="text-[13px] text-tm-muted">davesplumbing.com.au</p>
      <p className="mt-1 text-lg font-medium text-tm-cta">{title}</p>
      <p className="mt-1 text-[13px] text-tm-muted">{description}</p>
    </DashCard>
  );
}
