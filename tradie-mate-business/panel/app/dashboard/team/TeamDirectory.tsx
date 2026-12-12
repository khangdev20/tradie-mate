"use client";

import { useId, useState } from "react";
import {
  DashCard,
  DashboardNote,
  DashboardTable,
  DashInput,
  Eyebrow,
  Icon,
  SampleAction,
  Segmented,
  StatusDot,
  type Column,
  Avatar,
  cn,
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
const tones: Record<string, StatusTone> = { ok: "positive", warn: "warning", bad: "danger", na: "neutral" };
const columns: Column[] = [
  { header: "Person" },
  { header: "Role", width: 110 },
  { header: "Licences and documents", width: 240 },
  { header: "Jobs this week", numeric: true, width: 90 },
  { header: "Last seen", width: 110 },
];
const matrixRoles = ["Owner", "Manager", "Tradie"] as const;

export function TeamDirectory() {
  const { role } = usePanelSession();
  const [section, setSection] = useState<(typeof options)[number]["value"]>("people");
  const [inviteRole, setInviteRole] = useState<(typeof inviteRoles)[number]>("Tradie");
  const roleHelpId = useId();
  return (
    <div>
      <Segmented label="Team view" options={[...options]} value={section} onChange={setSection} className="mt-5 w-fit" />
      <div className="mt-[18px] space-y-4">
        {section === "people" ? (
          <>
            <DashboardNote tone="warning" icon="alert" className="rounded-[12px]! bg-tm-os-team-warn-bg! px-[18px]! py-3.5! text-tm-os-team-warn-text! leading-5!">
              <strong className="font-semibold">2 people need attention.</strong> Minh&apos;s plumbing licence ends in 18 days. Luke cannot be given jobs until he uploads his White Card.
            </DashboardNote>
            <DashboardTable label="Team members" columns={columns} rows={team.map(([, name, personRole, trade, tone, status, jobs, seen]) => [
              <div key={name} className="flex items-center gap-3"><Avatar name={name} size={40} tone="soft" /><div><p className="font-medium">{name}</p><p className="text-[13px] text-tm-muted">{trade}</p></div></div>,
              personRole,
              <span key="status" className="inline-flex items-center gap-[7px] text-[13px]"><StatusDot tone={tones[tone] ?? "neutral"} />{status}</span>,
              jobs,
              <span className="text-tm-os-muted" key="seen">{seen}</span>,
            ])} />
            <div className="flex flex-wrap gap-6 text-[13px] leading-[19px] text-tm-muted">
              <span>Someone with an expired or missing licence is blocked from new jobs. Their old jobs stay.</span>
              <span>Sign-in uses email and password, with a code if you turn on two-step.</span>
            </div>
          </>
        ) : (
          <div className={role === "owner" ? "grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_300px]" : undefined}>
            <table className="tm-table tm-rows-44 w-full border-collapse text-[13px]">
              <caption className="sr-only">Permissions by role</caption>
              <thead>
                <tr className="border-b border-tm-os-row-line bg-tm-os-th-bg text-[12px] text-tm-os-muted">
                  <th scope="col" className="px-3.5 text-left font-normal">What they can do</th>
                  {matrixRoles.map((matrixRole) => (
                    <th key={matrixRole} scope="col" className={cn("w-[100px] px-2 text-center font-normal", matrixRole === inviteRole && "font-semibold text-tm-ink")}>{matrixRole}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {permissions.map(([permission, roles]) => (
                  <tr key={permission} className="tm-tr border-b border-tm-os-row-line">
                    <td className="px-3.5">{permission}</td>
                    {roles.map((allowed, index) => (
                      <td key={matrixRoles[index]} className={cn("w-[100px] px-2 text-center", matrixRoles[index] === inviteRole && "bg-tm-fill")}>
                        {allowed ? (
                          <Icon name="check" size={20} className="mx-auto text-tm-cta" label={`${matrixRoles[index]}: allowed`} />
                        ) : (
                          <span className="inline-flex items-center justify-center" role="img" aria-label={`${matrixRoles[index]}: no access`}>
                            <span aria-hidden className="block h-0.5 w-2.5 bg-tm-hairline-strong" />
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {role === "owner" && <DashCard as="section">
              <Eyebrow>INVITE SOMEONE</Eyebrow>
              <div className="mt-3.5">
                <DashInput label="Email or mobile" placeholder="name@example.com" />
              </div>
              <p className="mt-3.5 mb-1.5 text-[13px] text-tm-muted">Their role</p>
              <Segmented label="Their role" aria-describedby={roleHelpId} className="bg-tm-hairline! motion-reduce:[&>button]:transition-none"
                options={inviteRoles.map((label) => ({ label, value: label }))} value={inviteRole} onChange={setInviteRole} />
              <p id={roleHelpId} className="mt-3 text-[13px] leading-[19px] text-tm-muted">{roleDescriptions[inviteRole]}</p>
              <SampleAction fullWidth size="sm" className="mt-4 motion-reduce:transition-none">Send invite</SampleAction>
            </DashCard>}
          </div>
        )}
      </div>
    </div>
  );
}