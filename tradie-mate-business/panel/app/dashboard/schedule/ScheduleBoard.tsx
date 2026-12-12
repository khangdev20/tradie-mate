"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  Button,
  DashboardPage,
  Group,
  GroupHeader,
  IconButton,
  SampleAction,
  Segmented,
  cn,
  focusRing,
} from "@tradiemate/ui";
import { useSchedule, useAssignJob } from "../../../lib/queries/facade";
import { schedulePeople, scheduleJobsFor, scheduleUnassigned } from "../../../lib/adapters/wave23";
import { ConfirmDialog } from "../../../components/confirm";
import { ErrorState, LoadingState } from "../../../components/states";
import { businessDay, formatDay } from "../../../lib/format";
import { PanelApiError } from "../../../lib/api";

const VIEWS = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
] as const;

const PERSON_ROLE = { owner: "Owner", manager: "Manager", tradie: "Tradie" } as const;
/** Licence state as text + a stripe tone, never colour alone (ADR-0042 §3.1/§3.3). */
const LICENCE_TONE = {
  ok: { text: "text-tm-os-muted", dot: "bg-tm-cta" },
  expiring: { text: "text-tm-os-tag-amber-text", dot: "bg-tm-os-tag-amber-dot" },
  blocked: { text: "text-tm-danger-text", dot: "bg-tm-danger-text" },
  none: { text: "text-tm-os-muted", dot: "bg-tm-os-control-line" },
} as const;

export function ScheduleBoard() {
  const [view, setView] = useState<"day" | "week">("week");
  const [dayIndex, setDayIndex] = useState(0);
  // Days are business-timezone days, not UTC days (ADR-0042 D10).
  const from = useMemo(() => businessDay(0), []);
  const to = useMemo(() => businessDay(6), []);
  const schedule = useSchedule(from, to);
  const assign = useAssignJob();
  const [picked, setPicked] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropCell, setDropCell] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [pending, setPending] = useState<{ jobId: string; personId: string; personName: string; jobTitle: string; day: string } | null>(null);
  const [keyboardDay, setKeyboardDay] = useState<string>("");
  // One Idempotency-Key per assignment intent, reused if the same assignment is retried (ADR-0042 D8).
  const intentKey = useRef("");

  const data = schedule.data;

  useEffect(() => {
    if (!data || !window.location.hash.startsWith("#job-")) return;
    document.getElementById(window.location.hash.slice(1))?.focus();
  }, [data]);
  const people = data ? schedulePeople(data) : [];
  const days = data?.days.map((d) => d.day) ?? [];
  const unassigned = data ? scheduleUnassigned(data) : [];
  const dayLabels = days.map((d) => formatDay(d));

  const conflict = assign.error instanceof PanelApiError
    ? ((assign.error.details as { reason?: string } | undefined)?.reason ?? assign.error.message)
    : assign.error?.message;

  /** Every assignment names a person and a day (ADR-0042 D2). */
  function requestPlace(jobId: string, personId: string, day: string) {
    const person = people.find((p) => p.id === personId);
    const job = unassigned.find((j) => j.id === jobId)
      ?? days.flatMap((d) => people.flatMap((p) => scheduleJobsFor(data!, p.id, d))).find((j) => j.id === jobId);
    if (!person || !job || !days.includes(day)) return;
    intentKey.current = crypto.randomUUID();
    setPending({ jobId, personId, personName: person.name, jobTitle: job.work, day });
  }

  function onDragStart(jobId: string) { setDraggingId(jobId); setPicked(jobId); }
  function onDragEnd() { setDraggingId(null); setDropCell(null); }
  function allowDrop(event: DragEvent, cell: string) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; setDropCell(cell); }
  function onDrop(event: DragEvent, personId: string, day: string) {
    event.preventDefault();
    const jobId = event.dataTransfer.getData("text/plain") || draggingId || picked;
    if (jobId) requestPlace(jobId, personId, day);
  }

  return (
    <DashboardPage
      currentHref="/dashboard/schedule"
      title="Schedule"
      actions={
        <>
          <Segmented label="Schedule view" options={[...VIEWS]} value={view} onChange={setView} />
          <SampleAction size="sm" icon="plus">New job</SampleAction>
        </>
      }
    >
      <p role="status" className="sr-only">{announcement}</p>
      {schedule.isLoading && <LoadingState label="Loading schedule" />}
      {schedule.error && <ErrorState message={schedule.error.message} onRetry={() => schedule.refetch()} />}
      {conflict && (
        <p role="alert" className="mb-3 rounded-tm-os-control bg-tm-danger-tint px-3 py-2 text-[13px] text-tm-danger-text">
          {conflict} The job was not moved.
        </p>
      )}

      <div className="mb-3.5 flex flex-wrap items-center gap-2">
        <IconButton icon="chevronLeft" aria-label={view === "week" ? "Previous week" : "Previous day"}
          onClick={() => { if (view === "day") setDayIndex((v) => Math.max(0, v - 1)); }} />
        <IconButton icon="chevronRight" aria-label={view === "week" ? "Next week" : "Next day"}
          onClick={() => { if (view === "day") setDayIndex((v) => Math.min(days.length - 1, v + 1)); }} />
        <h2 className="ml-1 text-[13px]! font-semibold">{view === "week" ? `${formatDay(from)} to ${formatDay(to)}` : dayLabels[dayIndex]}</h2>
      </div>

      {picked != null ? (
        <p className="mb-3 rounded-tm-os-control bg-tm-cta-tint px-3 py-2 text-[13px] text-tm-cta-tint-text" role="status">
          Job selected. Drag onto a person, or click a free cell to place it.
        </p>
      ) : null}

      <div className="flex flex-wrap items-start gap-4 xl:flex-nowrap">
        <div className="min-w-0 flex-1">
          {view === "week" && data ? (
            <Group aria-label="Week schedule" className="overflow-x-auto!">
              <div role="grid" aria-label="Week schedule" className="min-w-[720px]">
                <div role="row" className="tm-th flex h-[30px] items-center border-b border-tm-os-row-line bg-tm-os-th-bg text-[12px] text-tm-os-muted">
                  <span role="columnheader" className="w-[104px] shrink-0 px-3.5"><span className="sr-only">Person</span></span>
                  {dayLabels.map((label) => <span key={label} role="columnheader" className="min-w-0 flex-1 px-2">{label}</span>)}
                </div>
                {people.map((person) => (
                  <div key={person.id} role="row" className="flex min-h-[116px] border-b border-tm-os-row-line last:border-b-0">
                    <div role="rowheader" className="w-[104px] shrink-0 px-3.5 py-2.5">
                      <p className="text-[13px] font-medium">{person.name}</p>
                      {person.role ? <p className="text-[11px] text-tm-os-muted">{PERSON_ROLE[person.role]}</p> : null}
                      {person.licenceText ? (
                        <p className={cn("mt-1 inline-flex items-center gap-1 text-[11px]", LICENCE_TONE[person.licenceTone].text)}>
                          <span aria-hidden className={cn("inline-block h-2 w-2 rounded-full", LICENCE_TONE[person.licenceTone].dot)} />
                          {person.licenceText}
                        </p>
                      ) : null}
                    </div>
                    {days.map((day, di) => {
                      const cell = `${person.id}:${day}`;
                      const cellJobs = scheduleJobsFor(data, person.id, day);
                      // A blocked person's cells are not selectable, and say why (ADR-0042 §3.2).
                      const blocked = person.licenceStatus === "blocked";
                      const canPlace = picked != null && !blocked;
                      return (
                        <div
                          key={day}
                          role="gridcell"
                          aria-label={blocked ? `${person.name}, ${dayLabels[di]}. Blocked: ${person.licenceText}` : `${person.name}, ${dayLabels[di]}`}
                          aria-disabled={picked != null && blocked ? true : undefined}
                          onDragOver={(e) => { if (!blocked) allowDrop(e, cell); }}
                          onDragLeave={() => setDropCell((c) => (c === cell ? null : c))}
                          onDrop={(e) => { if (!blocked) onDrop(e, person.id, day); }}
                          onClick={() => { if (canPlace && picked) requestPlace(picked, person.id, day); }}
                          className={cn("min-w-0 flex-1 border-l border-tm-grid-line p-1.5 transition-colors",
                            canPlace && "cursor-pointer bg-tm-os-cell-pick",
                            picked != null && blocked && "cursor-not-allowed opacity-60",
                            dropCell === cell && "bg-tm-cta-tint")}
                        >
                          {cellJobs.map((job) => (
                            <div
                              key={job.id}
                              id={`job-${job.id}`}
                              tabIndex={-1}
                              draggable
                              onDragStart={(e) => { e.dataTransfer.setData("text/plain", job.id); onDragStart(job.id); }}
                              onDragEnd={onDragEnd}
                              className={cn("mb-1 cursor-grab rounded-[5px] border-l-[3px] px-[7px] py-[5px] text-[12px] leading-[15px]",
                                job.status === "ok" ? "border-tm-cta bg-tm-os-ev-ok" : "border-tm-os-tag-amber-dot bg-tm-os-tag-amber-bg",
                                picked === job.id && "ring-2 ring-tm-cta")}
                            >
                              <b className="font-semibold">{job.time}</b><br />{job.work}, {job.suburb}
                              {job.customerName ? <span className="mt-0.5 block truncate text-tm-os-muted">{job.customerName}{job.customerPhone ? ` · ${job.customerPhone}` : ""}</span> : null}
                              {job.notes ? <span className="mt-0.5 block truncate italic text-tm-os-muted">{job.notes}</span> : null}
                            </div>
                          ))}
                          {canPlace && !cellJobs.length ? <p className="px-0.5 py-1.5 text-[12px] text-tm-cta">Put here</p> : null}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </Group>
          ) : view === "day" && data ? (
            <div role="region" aria-label={`Schedule for ${dayLabels[dayIndex]}`} className="min-h-[320px] space-y-3 rounded-tm-os-card border border-tm-os-line bg-tm-surface p-4">
              {people.flatMap((p) => scheduleJobsFor(data, p.id, days[dayIndex] ?? "")).map((job) => (
                <div key={job.id} className="rounded-[5px] border-l-[3px] border-tm-cta bg-tm-os-ev-ok px-3 py-2 text-[13px]">
                  <b>{job.time}</b> {job.work}, {job.suburb}
                  {job.customerName ? <span className="block text-[12px] text-tm-os-muted">{job.customerName}{job.customerPhone ? ` · ${job.customerPhone}` : ""}</span> : null}
                  {job.notes ? <span className="block text-[12px] italic text-tm-os-muted">{job.notes}</span> : null}
                </div>
              ))}
              {!people.some((p) => scheduleJobsFor(data, p.id, days[dayIndex] ?? "").length) && (
                <p className="text-[13px] text-tm-os-muted">No jobs on this day yet.</p>
              )}
            </div>
          ) : null}
        </div>

        <div className="w-full shrink-0 xl:w-[260px]">
          <Group aria-label="Not given out yet">
            <GroupHeader actions={<span className="font-normal text-tm-os-muted">{unassigned.length}</span>}>Not given out yet</GroupHeader>
            {unassigned.length ? unassigned.map((job) => (
              <button
                key={job.id}
                id={`job-${job.id}`}
                type="button"
                aria-pressed={picked === job.id}
                draggable
                onDragStart={(e) => { e.dataTransfer.setData("text/plain", job.id); onDragStart(job.id); }}
                onDragEnd={onDragEnd}
                onClick={() => setPicked(picked === job.id ? null : job.id)}
                className={cn("tm-row flex min-h-[52px] w-full items-center gap-3 border-b border-tm-os-row-line px-3.5 text-left text-[13px] last:border-b-0 hover:bg-tm-os-row-hover", picked === job.id && "bg-tm-os-row-on", focusRing)}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{job.work}, {job.suburb}</span>
                  <span className="mt-px block text-[12px] text-tm-os-muted">{picked === job.id ? "Tap a free cell to place it" : "Tap to give it out"}</span>
                </span>
              </button>
            )) : (
              <p className="tm-row flex min-h-10 items-center px-3.5 text-[13px] text-tm-os-muted">Every job has someone on it.</p>
            )}
          </Group>
          {view === "week" && picked != null && people.length && days.length ? (
            <div className="mt-4 space-y-2 border-t border-dashed border-tm-hairline-strong pt-3">
              <p className="text-[13px] text-tm-os-muted">Or assign with the keyboard: choose a day, then a person.</p>
              <label className="flex flex-col gap-1 text-[13px]">
                <span className="font-medium">Day</span>
                <select
                  className={cn("min-h-11 rounded-tm-os-control border border-tm-os-control-line bg-tm-surface px-2 text-[13px]", focusRing)}
                  value={days.includes(keyboardDay) ? keyboardDay : days[0]}
                  onChange={(event) => setKeyboardDay(event.target.value)}
                >
                  {days.map((d, i) => <option key={d} value={d}>{dayLabels[i]}</option>)}
                </select>
              </label>
              <div className="flex flex-wrap gap-2">
                {people.map((p) => {
                  const blocked = p.licenceStatus === "blocked";
                  return (
                    <Button key={p.id} size="sm" variant="secondary" disabled={blocked}
                      aria-label={blocked ? `${p.name} is blocked: ${p.licenceText}` : p.name}
                      onClick={() => { if (!blocked && picked) requestPlace(picked, p.id, days.includes(keyboardDay) ? keyboardDay : days[0]!); }}>
                      {p.name}{blocked ? " (blocked)" : ""}
                    </Button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={!!pending}
        title="Give out this job?"
        confirmLabel="Assign"
        pending={assign.isPending}
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (!pending) return;
          assign.mutate({ jobId: pending.jobId, profileId: pending.personId, day: pending.day, idempotencyKey: intentKey.current }, {
            onSuccess: () => {
              setAnnouncement(`${pending.jobTitle} assigned to ${pending.personName}.`);
              setPending(null); setPicked(null);
            },
            onError: () => setPending(null),
          });
        }}
      >
        <strong>{pending?.jobTitle}</strong> will be assigned to <strong>{pending?.personName}</strong> on <strong>{pending ? formatDay(pending.day) : ""}</strong> and appear on their schedule in the app.
      </ConfirmDialog>
    </DashboardPage>
  );
}