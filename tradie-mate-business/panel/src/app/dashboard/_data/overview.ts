// Sample data for the Overview board (design/SiteDashboard.dc.html).
// Prototype only — no API (ADR-0033).

export const overviewDateLine = "Saturday 29 November · Two jobs on the go";

export const overviewStats: {
  label: string;
  value: string;
  sub: string;
  subTone?: "positive" | "warning";
}[] = [
  { label: "Paid this month", value: "$12,480", sub: "+18% on October", subTone: "positive" },
  { label: "Owed to you", value: "$3,420", sub: "$860 overdue", subTone: "warning" },
  { label: "Next 30 days", value: "+$9,860", sub: "$2,410 going out" },
  { label: "Keep for BAS", value: "$996", sub: "$11,484 is yours" },
];

export const overviewToday: {
  time: string;
  work: string;
  suburb: string;
  person: string;
  status: string;
  tone: "positive" | "warning" | "neutral";
}[] = [
  { time: "7:30 am", work: "Hot water", suburb: "Paddington", person: "Dave", status: "Done", tone: "neutral" },
  { time: "9:42 am", work: "Blocked kitchen drain", suburb: "Milton", person: "Dave", status: "On site now", tone: "positive" },
  { time: "1:00 pm", work: "Tap repair", suburb: "Red Hill", person: "Dave", status: "Next", tone: "neutral" },
  { time: "8:00 am", work: "Bathroom", suburb: "Ashgrove", person: "Minh", status: "Done", tone: "neutral" },
  { time: "10:30 am", work: "Toilet", suburb: "Kelvin Grove", person: "Minh", status: "8 min away", tone: "positive" },
  { time: "2:00 pm", work: "Grease trap", suburb: "Hamilton", person: "Minh", status: "Waiting on reply", tone: "warning" },
];

export const overviewWebsite = {
  visits: "412",
  requests: "9",
  published: "2 days ago",
};

export const overviewTasks: {
  title: string;
  detail: string;
  href: string;
  action: string;
  icon: "message" | "calendar" | "card" | "alert" | "star";
  chip: "green" | "neutral" | "red" | "amber";
}[] = [
  { title: "3 new enquiries", detail: "Sarah K. wants hot water fixed tomorrow", href: "/dashboard/enquiries", action: "Reply", icon: "message", chip: "green" },
  { title: "2 jobs nobody has", detail: "Outdoor tap, Red Hill · Cooktop, Ashgrove", href: "/dashboard/schedule", action: "Give out", icon: "calendar", chip: "neutral" },
  { title: "$860.00 overdue", detail: "Hamilton Cafe · Priya N.", href: "/dashboard/payments", action: "Remind", icon: "card", chip: "red" },
  { title: "Minh's licence ends 16 Dec", detail: "He can upload the new one in the app", href: "/dashboard/team", action: "Nudge", icon: "alert", chip: "amber" },
  { title: "2 reviews to reply to", detail: "Tom R. · George H.", href: "/dashboard/reviews", action: "Reply", icon: "star", chip: "neutral" },
];

export const overviewPayments: { name: string; meta: string; amount: string; when: string }[] = [
  { name: "Sarah K.", meta: "INV 1042 · by card", amount: "$286.00", when: "Today" },
  { name: "Milton Court BC", meta: "INV 1039 · bank transfer", amount: "$160.00", when: "Fri" },
  { name: "George H.", meta: "INV 1031 · by card", amount: "$180.00", when: "Oct" },
];