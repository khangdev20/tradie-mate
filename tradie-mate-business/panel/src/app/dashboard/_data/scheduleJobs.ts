export type ScheduleJobStatus = "ok" | "new";

export type ScheduleJob = {
  id: number;
  tradie: string | null;
  day: number | null;
  time: string;
  work: string;
  customer: string;
  suburb: string;
  status: ScheduleJobStatus;
  phone?: string;
  notes?: string;
};

export const scheduleJobs: ScheduleJob[] = [
  {
    id: 1,
    tradie: "dave",
    day: 0,
    time: "8:00",
    work: "Hot water",
    customer: "Tom Ridley",
    suburb: "Bardon",
    status: "ok",
    phone: "0412 555 019",
  },
  {
    id: 2,
    tradie: "dave",
    day: 1,
    time: "9:00",
    work: "Blocked drain",
    customer: "Priya N.",
    suburb: "Milton",
    status: "ok",
    phone: "0498 112 640",
  },
  {
    id: 3,
    tradie: "dave",
    day: 1,
    time: "13:30",
    work: "Tap repair",
    customer: "Sarah K.",
    suburb: "Paddington",
    status: "ok",
  },
  {
    id: 4,
    tradie: "dave",
    day: 4,
    time: "8:30",
    work: "Hot water",
    customer: "Hamilton Cafe",
    suburb: "Paddington",
    status: "new",
    notes: "Waiting on parts confirm",
  },
  {
    id: 5,
    tradie: "minh",
    day: 0,
    time: "10:00",
    work: "Bathroom rough-in",
    customer: "Alex P.",
    suburb: "Ashgrove",
    status: "ok",
  },
  {
    id: 6,
    tradie: "minh",
    day: 2,
    time: "8:00",
    work: "Grease trap",
    customer: "Harbour Deli",
    suburb: "Hamilton",
    status: "ok",
  },
  {
    id: 7,
    tradie: "minh",
    day: 3,
    time: "14:00",
    work: "Toilet",
    customer: "Jen W.",
    suburb: "Kelvin Grove",
    status: "new",
  },
  {
    id: 8,
    tradie: null,
    day: null,
    time: "",
    work: "Outdoor tap",
    customer: "Mark L.",
    suburb: "Red Hill",
    status: "new",
    phone: "0417 889 205",
  },
  {
    id: 9,
    tradie: null,
    day: null,
    time: "",
    work: "Cooktop gas",
    customer: "George H.",
    suburb: "Ashgrove",
    status: "new",
  },
];
