"use client";

import { useState } from "react";
import {
  CardHeading,
  DashCard,
  DashboardPage,
  SampleAction,
  ScheduleBlock,
  ScheduleGrid,
  Segmented,
  TextLink,
  scheduleTone,
  type ScheduleStatus,
  Button,
  IconButton,
  StatusText,
} from "@tradiemate/ui";
import { scheduleJobs } from "../_data/scheduleJobs";
import { schedulePeople } from "../_data/schedulePeople";

const days = ["Mon 30", "Tue 1 Dec", "Wed 2", "Thu 3", "Fri 4", "Sat 5"];
const legend = ["Confirmed", "Waiting for the customer", "Cannot take jobs"] satisfies ScheduleStatus[];
const views = [{ value: "day", label: "Day" }, { value: "week", label: "Week" }] as const;
type Job = { id: number; tradie: string | null; day: number | null; time: string; work: string; status: "ok" | "new" };

export function ScheduleBoard() {
  const [view, setView] = useState<"day" | "week">("week");
  const [day, setDay] = useState(0);
  const [jobs, setJobs] = useState<Job[]>([...scheduleJobs]);
  const [picked, setPicked] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const unassigned = jobs.filter(({ tradie }) => !tradie);
  const displayedDays = view === "week" ? days.map((_, index) => index) : [day];

  function assign(tradie: string, name: string, dayIndex: number) {
    const job = jobs.find(({ id }) => id === picked);
    if (!job) return;
    setJobs(jobs.map((item) => item.id === picked ? { ...item, tradie, day: dayIndex, time: "9:00" } : item));
    setPicked(null);
    setAnnouncement(`${job.work} assigned to ${name}, ${days[dayIndex]} at 9:00.`);
  }

  return (
    <DashboardPage currentHref="/dashboard/schedule" title="Schedule" lead="See who is where this week. Give out new jobs, or drag them to a different day."
      actions={<><Segmented label="Schedule view" options={[...views]} value={view} onChange={setView} /><SampleAction size="sm" icon="plus">New job</SampleAction></>}>
      <div className="mb-4 mt-6 flex items-center gap-2">
        {view === "day" ? <IconButton icon="chevronLeft" aria-label="Previous day" disabled={day === 0} onClick={() => setDay(day - 1)} /> : null}
        <h2 className="text-tm-body font-semibold">{view === "week" ? "Next week, 30 Nov to 5 Dec" : days[day]}</h2>
        {view === "day" ? <IconButton icon="chevronRight" aria-label="Next day" disabled={day === days.length - 1} onClick={() => setDay(day + 1)} /> : null}
      </div>
      <p role="status" className="sr-only">{announcement}</p>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(240px,290px)]">
        <div className="min-w-0">
          <ScheduleGrid days={displayedDays.map((index) => days[index]!)}
            crew={schedulePeople.map((person) => ({
              name: person.name,
              role: person.role,
              days: displayedDays.map((index, position) => (
                <div key={index} className="space-y-1.5">
                  {jobs.filter((job) => job.tradie === person.id && job.day === index).map((job) => (
                    <ScheduleBlock key={job.id} title={job.work} time={job.time} status={job.status === "ok" ? "Confirmed" : "Waiting for the customer"} />
                  ))}
                  {!person.available && position === 0 ? <StatusText tone="danger">Licence missing</StatusText> : null}
                  {picked && person.available ? (
                    <Button size="sm" variant="outline" fullWidth onClick={() => assign(person.id, person.name, index)}
                      aria-label={`Assign to ${person.name} for ${days[index]}`}>Assign</Button>
                  ) : null}
                </div>
              )),
            }))} />
          <div className="mt-4 flex flex-wrap gap-4">{legend.map((status) => <StatusText key={status} tone={scheduleTone[status]}>{status}</StatusText>)}</div>
        </div>
        <DashCard className="p-5">
          <CardHeading>Not given out yet <span className="ml-1 text-tm-muted">{unassigned.length}</span></CardHeading>
          {unassigned.length ? (
            <ul className="mt-3 space-y-2">
              {unassigned.map((job) => (
                <li key={job.id}>
                  <Button size="sm" variant="outline" fullWidth className="flex-col items-start! gap-0! py-2 text-left" aria-pressed={picked === job.id}
                    onClick={() => setPicked(picked === job.id ? null : job.id)}>
                    <span>{job.work}</span><span className="text-[13px] font-normal text-tm-muted">{picked === job.id ? "Choose a crew member and day" : "Tap to give it out"}</span>
                  </Button>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-tm-muted">All jobs have been assigned.</p>}
          <p className="mt-4 text-[13px] text-tm-muted">Luke cannot be given jobs until his White Card is uploaded.</p>
          <TextLink href="/dashboard/team">See Team</TextLink>
        </DashCard>
      </div>
    </DashboardPage>
  );
}
