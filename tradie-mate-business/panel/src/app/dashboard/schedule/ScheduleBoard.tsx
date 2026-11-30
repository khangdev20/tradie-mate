"use client";

import { useMemo, useState, type DragEvent } from "react";
import {
  CardHeading,
  DashCard,
  DashboardPage,
  SampleAction,
  ScheduleJobCard,
  type ScheduleJobCardStatus,
  Segmented,
  TextLink,
  Button,
  IconButton,
  StatusText,
} from "@tradiemate/ui";
import { scheduleJobs, type ScheduleJob } from "../_data/scheduleJobs";
import { schedulePeople } from "../_data/schedulePeople";

const WEEK_START = new Date(2026, 10, 30);
const DAY_LABELS = ["Mon 30", "Tue 1 Dec", "Wed 2", "Thu 3", "Fri 4", "Sat 5"] as const;
const VIEWS = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
] as const;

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

export function ScheduleBoard() {
  const [view, setView] = useState<"day" | "week">("week");
  const [dayIndex, setDayIndex] = useState(0);
  const [jobs, setJobs] = useState<ScheduleJob[]>(() => scheduleJobs.map((job) => ({ ...job })));
  const [picked, setPicked] = useState<number | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dropDay, setDropDay] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const unassigned = useMemo(() => jobs.filter((job) => !job.tradie), [jobs]);
  const weekTitle = "Week of 30 Nov to 5 Dec";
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
    setDropDay(null);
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
    setDropDay(null);
  }

  function allowDrop(event: DragEvent, day: number) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDropDay(day);
  }

  function onDrop(event: DragEvent, day: number) {
    event.preventDefault();
    const raw = event.dataTransfer.getData("text/plain");
    const jobId = Number(raw || draggingId || picked);
    if (!Number.isFinite(jobId)) return;
    placeJob(jobId, day);
  }

  function jobsForDay(day: number) {
    return jobs.filter((job) => job.tradie && job.day === day).sort(sortByTime);
  }

  function renderCard(job: ScheduleJob, density: "compact" | "expanded") {
    return (
      <ScheduleJobCard
        key={job.id}
        density={density}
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
    );
  }

  return (
    <DashboardPage
      currentHref="/dashboard/schedule"
      title="Schedule"
      lead="See who is where this week. Give out new jobs, or drag them to a different day."
      actions={
        <>
          <Segmented label="Schedule view" options={[...VIEWS]} value={view} onChange={setView} />
          <SampleAction size="sm" icon="plus">New job</SampleAction>
        </>
      }
    >
      <p role="status" className="sr-only">{announcement}</p>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {view === "day" ? (
          <IconButton
            icon="chevronLeft"
            aria-label="Previous day"
            disabled={dayIndex === 0}
            onClick={() => setDayIndex((value) => Math.max(0, value - 1))}
          />
        ) : null}
        <h2 className="text-tm-body font-semibold">{view === "week" ? weekTitle : dayTitle}</h2>
        {view === "day" ? (
          <IconButton
            icon="chevronRight"
            aria-label="Next day"
            disabled={dayIndex >= DAY_LABELS.length - 1}
            onClick={() => setDayIndex((value) => Math.min(DAY_LABELS.length - 1, value + 1))}
          />
        ) : (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setView("week");
              setDayIndex(0);
              announce(`Showing ${weekTitle}.`);
            }}
          >
            Today
          </Button>
        )}
      </div>

      {picked != null ? (
        <p className="mb-3 rounded-tm-control bg-tm-cta-tint px-3 py-2 text-[13px] text-tm-cta-tint-text" role="status">
          Job selected. Drag onto a day, or click a day column to place it.
        </p>
      ) : null}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(240px,290px)]">
        <div className="min-w-0">
          {view === "week" ? (
            <div
              role="grid"
              aria-label="Week schedule"
              className="overflow-x-auto rounded-tm-card border border-tm-hairline-strong bg-tm-surface"
            >
              <div className="grid min-w-[720px] grid-cols-6 divide-x divide-tm-hairline">
                {DAY_LABELS.map((label, day) => (
                  <div
                    key={label}
                    role="gridcell"
                    aria-label={label}
                    onDragOver={(event) => allowDrop(event, day)}
                    onDragLeave={() => setDropDay((current) => (current === day ? null : current))}
                    onDrop={(event) => onDrop(event, day)}
                    onClick={() => {
                      if (picked != null) placeJob(picked, day);
                    }}
                    className={`min-h-[280px] p-2 transition-colors ${dropDay === day ? "bg-tm-cta-tint/60" : ""} ${picked != null ? "cursor-pointer" : ""}`}
                  >
                    <p className="mb-2 px-1 text-[12px] font-semibold text-tm-muted">{label}</p>
                    <div className="space-y-2">
                      {jobsForDay(day).map((job) => renderCard(job, "compact"))}
                      {picked != null && jobsForDay(day).length === 0 ? (
                        <p className="px-1 text-[12px] text-tm-cta">Drop here</p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div
              role="region"
              aria-label={`Schedule for ${dayTitle}`}
              onDragOver={(event) => allowDrop(event, dayIndex)}
              onDrop={(event) => onDrop(event, dayIndex)}
              className={`min-h-[320px] space-y-3 rounded-tm-card border border-tm-hairline-strong bg-tm-surface p-4 ${dropDay === dayIndex ? "bg-tm-cta-tint/40" : ""}`}
            >
              {jobsForDay(dayIndex).length ? (
                jobsForDay(dayIndex).map((job) => renderCard(job, "expanded"))
              ) : (
                <p className="text-tm-muted">No jobs on this day yet. Drag one in from the list.</p>
              )}
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-4 text-[13px]">
            <StatusText tone="positive">Confirmed</StatusText>
            <StatusText tone="warning">Waiting for the customer</StatusText>
            <StatusText tone="neutral">Not assigned</StatusText>
          </div>
        </div>

        <DashCard className="p-5">
          <CardHeading>
            Not given out yet <span className="ml-1 text-tm-muted">{unassigned.length}</span>
          </CardHeading>
          {unassigned.length ? (
            <ul className="mt-3 space-y-2">
              {unassigned.map((job) => (
                <li key={job.id}>
                  <ScheduleJobCard
                    density="compact"
                    assignee="Not assigned"
                    work={job.work}
                    customer={job.customer}
                    suburb={job.suburb}
                    status="Not assigned"
                    phone={job.phone}
                    draggable
                    dragPayload={String(job.id)}
                    onDragStart={() => onDragStart(job.id)}
                    onDragEnd={onDragEnd}
                    selected={picked === job.id}
                    onSelect={() => setPicked(picked === job.id ? null : job.id)}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-tm-muted">All jobs have been assigned.</p>
          )}
          <p className="mt-4 text-[13px] text-tm-muted">
            Luke cannot be given jobs until his White Card is uploaded.
          </p>
          <TextLink href="/dashboard/team">See Team</TextLink>
          {view === "week" && picked != null ? (
            <div className="mt-4 space-y-2 border-t border-dashed border-tm-hairline-strong pt-3">
              <p className="text-[13px] text-tm-muted">Or place with the keyboard:</p>
              <div className="flex flex-wrap gap-2">
                {DAY_LABELS.map((label, day) => (
                  <Button key={label} size="sm" variant="outline" onClick={() => placeJob(picked, day)}>
                    {label}
                  </Button>
                ))}
              </div>
            </div>
          ) : null}
        </DashCard>
      </div>
    </DashboardPage>
  );
}
