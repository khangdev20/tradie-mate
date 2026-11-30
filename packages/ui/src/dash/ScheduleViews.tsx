import type { ReactNode } from "react";
import { StatusText, type StatusTone } from "../ds/Status";
import { TableScroll } from "./DashboardContent";
export { ScheduleJobCard, type ScheduleJobCardProps, type ScheduleJobCardStatus } from "./ScheduleJobCard";

export type ScheduleStatus = "Confirmed" | "Waiting for the customer" | "Cannot take jobs" | "On site";

export const scheduleTone: Record<ScheduleStatus, StatusTone> = {
  Confirmed: "positive",
  "Waiting for the customer": "warning",
  "Cannot take jobs": "danger",
  "On site": "positive",
};

/** @deprecated Prefer ScheduleJobCard for assignee + customer fields. */
export function ScheduleBlock({ title, time, status }: { title: string; time?: string; status: ScheduleStatus }) {
  return (
    <div className="rounded-lg border border-tm-hairline bg-tm-fill px-2.5 py-2 text-[13px] leading-snug">
      {time ? <p className="text-tm-muted">{time}</p> : null}
      <p className="font-medium">{title}</p>
      <StatusText tone={scheduleTone[status]} className="mt-1 text-[12px]!">{status}</StatusText>
    </div>
  );
}

export function ScheduleGrid({ days, crew }: {
  days: readonly string[];
  crew: { name: string; role: string; days: ReactNode[] }[];
}) {
  return (
    <TableScroll label="Crew schedule">
      <table className="w-full min-w-[570px] table-fixed border-collapse text-[13px]">
        <caption className="sr-only">Crew schedule by day</caption>
        <thead>
          <tr className="border-b border-tm-hairline-strong">
            <th scope="col" className="w-24 px-2.5 py-2 text-left font-medium text-tm-muted">Crew</th>
            {days.map((day) => <th scope="col" key={day} className="px-2 py-2 text-left font-medium text-tm-muted">{day}</th>)}
          </tr>
        </thead>
        <tbody>
          {crew.map((person) => (
            <tr key={person.name} className="border-b border-tm-hairline">
              <th scope="row" className="px-2.5 py-3 text-left align-top">
                <span className="block font-semibold">{person.name}</span>
                <span className="font-normal text-tm-muted">{person.role}</span>
              </th>
              {person.days.map((content, index) => <td key={days[index]} className="border-l border-tm-hairline p-1.5 align-top"><div className="min-h-16 space-y-1.5">{content}</div></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  );
}

export function DayTimeline({ crews, now }: {
  crews: { name: string; jobs: { title: string; note: string; start: number; length: number; current?: boolean; waiting?: boolean }[] }[];
  now: { label: string; position: number };
}) {
  return (
    <TableScroll label="Today's timeline">
      <div className="relative min-w-[550px]">
        <div className="pointer-events-none absolute inset-y-0 left-14 right-0 z-10">
          <span className="absolute inset-y-0 w-px bg-tm-danger-dot" style={{ left: `${now.position}%` }}>
            <span className="absolute bottom-0 -translate-x-1/2 rounded bg-tm-danger-tint px-1.5 py-0.5 text-[11px] font-semibold text-tm-danger-text">
              <span className="sr-only">Current time </span>{now.label}
            </span>
          </span>
        </div>
        {crews.map(({ name, jobs }) => (
          <div key={name} className="flex items-center gap-2">
            <p className="w-12 shrink-0 text-[13px] font-medium">{name}</p>
            <ul aria-label={`${name}'s jobs today`} className="relative min-h-[58px] flex-1 border-b border-tm-hairline">
              {jobs.map((job) => (
                <li key={job.title} className={`absolute inset-y-1 grid content-center rounded-lg border px-2 text-[12px] leading-tight ${job.current ? "border-tm-forest bg-tm-forest text-tm-surface" : job.waiting ? "border-tm-hairline bg-tm-warn-tint text-tm-warn-text" : "border-tm-hairline bg-tm-cta-tint text-tm-cta-tint-text"}`}
                  style={{ left: `${job.start}%`, width: `${job.length}%` }}>
                  <strong className="font-semibold">{job.title}</strong>
                  <span>{job.note}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div aria-hidden className="ml-14 mt-2 flex justify-between text-[12px] text-tm-muted">
          {["7am", "8", "9", "10", "11", "12pm", "1", "2", "3", "4"].map((time) => <span key={time}>{time}</span>)}
        </div>
      </div>
    </TableScroll>
  );
}
