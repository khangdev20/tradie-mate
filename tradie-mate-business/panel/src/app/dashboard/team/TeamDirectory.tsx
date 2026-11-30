"use client";

import { useId, useState } from "react";
import {
  DashCard,
  DashboardNote,
  DashboardTable,
  DashInput,
  SampleAction,
  Segmented,
  type Column,
  Avatar,
  StatusText,
  type StatusTone,
} from "@tradiemate/ui";
import { team } from "../_data/team";
import { permissions } from "../_data/permissions";
import { usePanelSession } from "../../panel-session";

const options = [{ value: "people", label: "People" }, { value: "roles", label: "Roles and access" }] as const;
const inviteRoles = ["Manager", "Tradie"] as const;
const roleDescriptions = {
  Manager: "Runs the diary and quotes. Cannot see earnings, payouts or bank details.",
  Tradie: "Sees only their own jobs and invoices. Must upload their own licences.",
};
const tones: Record<string, StatusTone> = { ok: "positive", warn: "warning", bad: "danger", none: "neutral" };
const columns: Column[] = [{ header: "Person" }, { header: "Role" }, { header: "Licences and documents" }, { header: "Jobs this week", numeric: true }, { header: "Last seen" }];

export function TeamDirectory() {
  const { role } = usePanelSession();
  const [section, setSection] = useState<(typeof options)[number]["value"]>("people");
  const [inviteRole, setInviteRole] = useState<(typeof inviteRoles)[number]>("Tradie");
  const roleHelpId = useId();
  return (
    <div className="mt-6">
      <Segmented label="Team view" options={[...options]} value={section} onChange={setSection} className="w-fit" />
      <div className="mt-5 space-y-4">
        {section === "people" ? (
          <>
            <DashboardNote tone="warning" icon="alert"><strong className="font-semibold">2 people need attention.</strong> Minh&apos;s plumbing licence ends in 18 days. Luke cannot be given jobs until he uploads his White Card.</DashboardNote>
            <DashboardTable label="Team members" columns={columns} rows={team.map(([, name, role, trade, tone, status, jobs, seen]) => [
              <div key={name} className="flex items-center gap-3"><Avatar name={name} size={40} tone="soft" /><div><p className="font-medium">{name}</p><p className="text-[13px] text-tm-muted">{trade}</p></div></div>,
              role, <StatusText key="status" tone={tones[tone] ?? "neutral"}>{status}</StatusText>, jobs, seen,
            ])} />
            <p className="text-tm-small text-tm-muted">Someone with an expired or missing licence is blocked from new jobs. Their old jobs stay. Sign-in uses email and password, with a code if you turn on two-step.</p>
          </>
        ) : (
          <div className={role === "owner" ? "grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_300px]" : undefined}>
            <DashboardTable label="Permissions by role" columns={["What they can do", "Owner", "Manager", "Tradie"].map((header) => ({ header }))}
              rows={permissions.map(([permission, roles]) => [permission, ...roles.map((allowed, index) => <StatusText key={index} tone={allowed ? "positive" : "neutral"}>{allowed ? "Allowed" : "No access"}</StatusText>)])} />
            {role === "owner" && <DashCard as="section">
              <h2 className="text-[12px] font-semibold tracking-[1px] text-tm-cta">INVITE SOMEONE</h2>
              <div className="mt-3.5">
                <DashInput label="Email or mobile" placeholder="name@example.com" className="bg-tm-surface!" />
              </div>
              <p className="mt-3.5 mb-1.5 text-[13px] text-tm-muted">Their role</p>
              <Segmented label="Their role" aria-describedby={roleHelpId} className="bg-tm-hairline! motion-reduce:[&>button]:transition-none"
                options={inviteRoles.map((label) => ({ label, value: label }))} value={inviteRole} onChange={setInviteRole} />
              <p id={roleHelpId} className="mt-3 text-[13px] text-tm-muted">{roleDescriptions[inviteRole]}</p>
              <SampleAction fullWidth size="sm" className="mt-4 min-h-12! motion-reduce:transition-none">Send invite</SampleAction>
            </DashCard>}
          </div>
        )}
      </div>
    </div>
  );
}
