"use client";

import { useMemo, useState, type DragEvent } from "react";
import Link from "next/link";
import {
  Button,
  DashboardPage,
  Group,
  GroupHeader,
  IconButton,
  SampleAction,
  ScheduleJobCard,
  Segmented,
  cn,
  focusRing,
  type ScheduleJobCardStatus,
} from "@tradiemate/ui";
import { scheduleJobs, type ScheduleJob } from "../_data/scheduleJobs";
import { schedulePeople } from "../_data/schedulePeople";

const DAY_LABELS = ["Mon 30", "Tue 1 Dec", "Wed 2", "Thu 3", "Fri 4", "Sat 5"] as const;
const VIEWS = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
] as const;

const STRIPES =
  "repeating-linear-gradient(135deg, var(--tm-os-canvas), var(--tm-os-canvas) 6px, var(--tm-os-th-bg) 6px, var(--tm-os-th-bg) 12px)";
const LEGEND_STRIPES =
  "repeating-linear-gradient(135deg, var(--tm-hairline-strong), var(--tm-hairline-strong) 2px, var(--tm-surface) 2px, var(--tm-surface) 4px)";

function personName(id: string | null) {
  if (!id) return "Not assigned";
  return schedulePeople.find((p) => p.id === id)?.name ?? id;
}

function cardStatus(job: ScheduleJob): ScheduleJobCardStatus {
  if (!job.tradie) return "Not assigned";
  return job.status === "ok" ? "Confirmed" : "Waiting for the customer";
}

function sortByTime(a: ScheduleJob, b: ScheduleJob) {
  return (a.time || "99:99").localeCompare(b.time || "99:99");
}

function formatTime(time: string) {
  const [h, m] = time.split(":").map(Number);
  if (h == null || Number.isNaN(h)) return time;
  const suffix = h >= 12 ? "pm" : "am";
  const hour = h % 12 || 12;
  return `${hour}:${String(m ?? 0).padStart(2, "0")} ${suffix}`;
}

export function ScheduleBoard() {
  const [view, setView] = useState<"day" | "week">("week");
  const [dayIndex, setDayIndex] = useState(0);
  const [jobs, setJobs] = useState<ScheduleJob[]>(() => scheduleJobs.map((job) => ({ ...job })));
  const [picked, setPicked] = useState<number | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dropCell, setDropCell] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const unassigned = useMemo(() => jobs.filter((job) => !job.tradie), [jobs]);
  const weekTitle = "Next week, 30 Nov to 5 Dec";
  const dayTitle = DAY_LABELS[dayIndex] ?? DAY_LABELS[0];

  function announce(message: string) {
    setAnnouncement(message);
  }

  function placeJob(jobId: number, day: number, tradieId?: string) {
    const job = jobs.find((item) => item.id === jobId);
    if (!job) return;

    let assignee = tradieId ?? job.tradie;
    if (!assignee) {
      const available = schedulePeople.find((person) => person.available);
      assignee = available?.id ?? null;
    }
    const person = schedulePeople.find((p) => p.id === assignee);
    if (assignee && person && !person.available) {
      announce(`${person.name} cannot take jobs until their licence is sorted.`);
      return;
    }

    setJobs((current) =>
      current.map((item) =>
        item.id === jobId
          ? {
              ...item,
              tradie: assignee,
              day,
              time: item.time || "9:00",
              status: item.status === "new" && assignee ? "ok" : item.status,
            }
          : item,
      ),
    );
    setPicked(null);
    setDraggingId(null);
    setDropCell(null);
    announce(
      `${job.work} for ${job.customer} (${job.suburb}) placed on ${DAY_LABELS[day]}, assigned to ${personName(assignee)}.`,
    );
  }

  function onDragStart(jobId: number) {
    setDraggingId(jobId);
    setPicked(jobId);
  }

  function onDragEnd() {
    setDraggingId(null);
    setDropCell(null);
  }

  function allowDrop(event: DragEvent, cell: string) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDropCell(cell);
  }

  function onDrop(event: DragEvent, day: number, tradieId?: string) {
    event.preventDefault();
    const raw = event.dataTransfer.getData("text/plain");
    const jobId = Number(raw || draggingId || picked);
    if (!Number.isFinite(jobId)) return;
    placeJob(jobId, day, tradieId);
  }

  function jobsFor(personId: string, day: number) {
    return jobs.filter((job) => job.tradie === personId && job.day === day).sort(sortByTime);
  }

  function jobsForDay(day: number) {
    return jobs.filter((job) => job.tradie && job.day === day).sort(sortByTime);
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

      <div className="mb-3.5 flex flex-wrap items-center gap-2">
        <IconButton
          icon="chevronLeft"
          aria-label={view === "week" ? "Previous week" : "Previous day"}
          onClick={() => {
            if (view === "day") setDayIndex((value) => Math.max(0, value - 1));
            else announce("The prototype shows one week.");
          }}
        />
        <IconButton
          icon="chevronRight"
          aria-label={view === "week" ? "Next week" : "Next day"}
          onClick={() => {
            if (view === "day") setDayIndex((value) => Math.min(DAY_LABELS.length - 1, value + 1));
            else announce("The prototype shows one week.");
          }}
        />
        <h2 className="ml-1 text-[13px]! font-semibold">{view === "week" ? weekTitle : dayTitle}</h2>
        <span className="min-w-2 flex-1" />
        <span className="inline-flex items-center gap-1.5 text-[12px] text-tm-os-muted">
          <i aria-hidden className="size-2.5 rounded-[3px] border-l-[3px] border-tm-cta bg-tm-os-ev-ok" />
          Confirmed
        </span>
        <span className="ml-2.5 inline-flex items-center gap-1.5 text-[12px] text-tm-os-muted">
          <i aria-hidden className="size-2.5 rounded-[3px] border-l-[3px] border-tm-os-tag-amber-dot bg-tm-os-tag-amber-bg" />
          Waiting for the customer
        </span>
        <span className="ml-2.5 inline-flex items-center gap-1.5 text-[12px] text-tm-os-muted">
          <i aria-hidden className="size-2.5 rounded-[3px] border-l-[3px] border-tm-hairline-strong" style={{ backgroundImage: LEGEND_STRIPES }} />
          Cannot take jobs
        </span>
      </div>

      {picked != null ? (
        <p className="mb-3 rounded-tm-os-control bg-tm-cta-tint px-3 py-2 text-[13px] text-tm-cta-tint-text" role="status">
          Job selected. Drag onto a day, or click a free cell to place it.
        </p>
      ) : null}

      <div className="flex flex-wrap items-start gap-4 xl:flex-nowrap">
        <div className="min-w-0 flex-1">
          {view === "week" ? (
            <Group aria-label="Week schedule" className="overflow-x-auto!">
              <div role="grid" aria-label="Week schedule" className="min-w-[720px]">
                <div role="row" className="tm-th flex h-[30px] items-center border-b border-tm-os-row-line bg-tm-os-th-bg text-[12px] text-tm-os-muted">
                  <span role="columnheader" className="w-[104px] shrink-0 px-3.5"><span className="sr-only">Person</span></span>
                  {DAY_LABELS.map((label) => (
                    <span key={label} role="columnheader" className="min-w-0 flex-1 px-2">{label}</span>
                  ))}
                </div>
                {schedulePeople.map((person) => (
                  <div key={person.id} role="row" className="flex min-h-[116px] border-b border-tm-os-row-line last:border-b-0">
                    <div role="rowheader" className="w-[104px] shrink-0 px-3.5 py-2.5">
                      <p className="text-[13px] font-medium">{person.name}</p>
                      <p className="text-[12px] text-tm-os-muted">{person.role}</p>
                      {!person.available ? <p className="mt-1 text-[12px] text-tm-danger-text">Licence missing</p> : null}
                    </div>
                    {DAY_LABELS.map((label, day) => {
                      const cell = `${person.id}:${day}`;
                      const cellJobs = jobsFor(person.id, day);
                      const canPlace = person.available && picked != null;
                      return (
                        <div
                          key={label}
                          role="gridcell"
                          aria-label={`${person.name}, ${label}`}
                          onDragOver={(event) => { if (person.available) allowDrop(event, cell); }}
                          onDragLeave={() => setDropCell((current) => (current === cell ? null : current))}
                          onDrop={(event) => { if (person.available) onDrop(event, day, person.id); }}
                          onClick={() => { if (canPlace) placeJob(picked, day, person.id); }}
                          className={cn(
                            "min-w-0 flex-1 border-l border-tm-grid-line p-1.5 transition-colors",
                            !person.available && "cursor-not-allowed",
                            canPlace && "cursor-pointer bg-tm-os-cell-pick",
                            dropCell === cell && "bg-tm-cta-tint",
                          )}
                          style={!person.available ? { backgroundImage: STRIPES } : undefined}
                        >
                          {cellJobs.map((job) => (
                            <div
                              key={job.id}
                              draggable
                              onDragStart={(event) => {
                                event.dataTransfer.setData("text/plain", String(job.id));
                                onDragStart(job.id);
                              }}
                              onDragEnd={onDragEnd}
                              className={cn(
                                "mb-1 cursor-grab rounded-[5px] border-l-[3px] px-[7px] py-[5px] text-[12px] leading-[15px]",
                                job.status === "ok" ? "border-tm-cta bg-tm-os-ev-ok" : "border-tm-os-tag-amber-dot bg-tm-os-tag-amber-bg",
                                picked === job.id && "ring-2 ring-tm-cta",
                              )}
                            >
                              <b className="font-semibold">{formatTime(job.time)}</b>
                              <br />
                              {job.work}, {job.suburb}
                            </div>
                          ))}
                          {canPlace && !cellJobs.length ? (
                            <p className="px-0.5 py-1.5 text-[12px] text-tm-cta">Put here</p>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </Group>
          ) : (
            <div
              role="region"
              aria-label={`Schedule for ${dayTitle}`}
              onDragOver={(event) => allowDrop(event, `day:${dayIndex}`)}
              onDrop={(event) => onDrop(event, dayIndex)}
              className={cn(
                "min-h-[320px] space-y-3 rounded-tm-os-card border border-tm-os-line bg-tm-surface p-4",
                dropCell === `day:${dayIndex}` && "bg-tm-cta-tint",
              )}
            >
              {jobsForDay(dayIndex).length ? (
                jobsForDay(dayIndex).map((job) => (
                  <ScheduleJobCard
                    key={job.id}
                    density="expanded"
                    assignee={personName(job.tradie)}
                    time={job.time || undefined}
                    work={job.work}
                    customer={job.customer}
                    suburb={job.suburb}
                    status={cardStatus(job)}
                    phone={job.phone}
                    notes={job.notes}
                    draggable
                    dragPayload={String(job.id)}
                    onDragStart={() => onDragStart(job.id)}
                    onDragEnd={onDragEnd}
                    selected={picked === job.id}
                    onSelect={() => setPicked(picked === job.id ? null : job.id)}
                  />
                ))
              ) : (
                <p className="text-[13px] text-tm-os-muted">No jobs on this day yet. Drag one in from the list.</p>
              )}
            </div>
          )}
        </div>

        <div className="w-full shrink-0 xl:w-[260px]">
          <Group aria-label="Not given out yet">
            <GroupHeader actions={<span className="font-normal text-tm-os-muted">{unassigned.length}</span>}>
              Not given out yet
            </GroupHeader>
            {unassigned.length ? (
              unassigned.map((job) => (
                <button
                  key={job.id}
                  type="button"
                  aria-pressed={picked === job.id}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData("text/plain", String(job.id));
                    onDragStart(job.id);
                  }}
                  onDragEnd={onDragEnd}
                  onClick={() => setPicked(picked === job.id ? null : job.id)}
                  className={cn(
                    "tm-row flex min-h-[52px] w-full items-center gap-3 border-b border-tm-os-row-line px-3.5 text-left text-[13px] last:border-b-0 hover:bg-tm-os-row-hover",
                    "pointer-coarse:min-h-11 max-md:min-h-11",
                    picked === job.id && "bg-tm-os-row-on",
                    focusRing,
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{job.work}, {job.suburb}</span>
                    <span className="mt-px block text-[12px] text-tm-os-muted">
                      {picked === job.id ? "Tap a free day to place it" : "Tap to give it out"}
                    </span>
                  </span>
                </button>
              ))
            ) : (
              <p className="tm-row flex min-h-10 items-center px-3.5 text-[13px] text-tm-os-muted">Every job has someone on it.</p>
            )}
          </Group>
          <p className="mt-3 px-1 text-[12px] leading-[17px] text-tm-os-muted">
            Luke cannot be given jobs until his White Card is uploaded.{" "}
            <Link href="/dashboard/team" className={cn("font-medium text-tm-ink underline underline-offset-2", focusRing)}>See Team</Link>
          </p>
          {view === "week" && picked != null ? (
            <div className="mt-4 space-y-2 border-t border-dashed border-tm-hairline-strong pt-3">
              <p className="text-[13px] text-tm-os-muted">Or place with the keyboard:</p>
              <div className="flex flex-wrap gap-2">
                {DAY_LABELS.map((label, day) => (
                  <Button key={label} size="sm" variant="secondary" onClick={() => placeJob(picked, day)}>
                    {label}
                  </Button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </DashboardPage>
  );
}