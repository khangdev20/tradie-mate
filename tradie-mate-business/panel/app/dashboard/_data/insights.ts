// Sample data for the Insights boards (design/SiteInsights*.dc.html).
// Prototype only — no API (ADR-0033).

export const profitByJobType: {
  type: string;
  jobs: number;
  avg: string;
  margin: number;
  barColor: string;
  hours: string;
  overHours?: boolean;
}[] = [
  { type: "Hot water", jobs: 8, avg: "$1,420", margin: 41, barColor: "bg-tm-forest", hours: "2.5h / 2.6h" },
  { type: "Gas fitting", jobs: 5, avg: "$680", margin: 38, barColor: "bg-tm-forest", hours: "2h / 2.2h" },
  { type: "Bathroom", jobs: 1, avg: "$6,200", margin: 33, barColor: "bg-tm-forest", hours: "32h / 36h" },
  { type: "Taps, toilets", jobs: 28, avg: "$240", margin: 29, barColor: "bg-tm-os-green-mid", hours: "1h / 1.2h" },
  { type: "Blocked drains", jobs: 22, avg: "$260", margin: 18, barColor: "bg-tm-os-tag-amber-dot", hours: "1h / 1.6h", overHours: true },
];

export const cashFlow = [
  { label: "This wk", incoming: 3420, outgoing: 640 },
  { label: "8 Dec", incoming: 2980, outgoing: 1210 },
  { label: "15 Dec", incoming: 2140, outgoing: 380 },
  { label: "22 Dec", incoming: 1320, outgoing: 180 },
];

export const leadSources = [
  { name: "Google search", enquiries: 41, jobs: 14, won: "34%", paid: "$8,960", share: 25.6, colorClassName: "bg-tm-forest" },
  { name: "Your website, direct", enquiries: 18, jobs: 7, won: "39%", paid: "$4,380", share: 12.5, colorClassName: "bg-tm-cta" },
  { name: "Past customers", enquiries: 9, jobs: 8, won: "89%", paid: "$6,720", share: 19.2, colorClassName: "bg-tm-os-green-mid" },
  { name: "Referrals", enquiries: 6, jobs: 4, won: "67%", paid: "$5,200", share: 14.8, colorClassName: "bg-tm-os-green-light" },
  { name: "Facebook", enquiries: 12, jobs: 2, won: "17%", paid: "$640", share: 1.8, colorClassName: "bg-tm-hairline-strong" },
  { name: "hipages", enquiries: 8, jobs: 2, won: "25%", paid: "$1,050", share: 3.0, colorClassName: "bg-tm-os-labour" },
  { name: "Not recorded", enquiries: 6, jobs: 5, won: "83%", paid: "$8,100", share: 23.1, colorClassName: "bg-tm-hairline" },
];

export const leadSuburbs: [string, number, string][] = [
  ["Paddington", 4120, "14 min"],
  ["Ashgrove", 5340, "18 min"],
  ["Milton", 3980, "12 min"],
  ["Bardon", 2210, "19 min"],
  ["Hamilton", 4060, "26 min"],
  ["Kelvin Grove", 840, "15 min"],
  ["Red Hill", 1180, "16 min"],
];

export const crewInsights = [
  {
    name: "Dave Mitchell", role: "Owner · Plumber", avatarClass: "bg-tm-workspace!", share: 67, hours: 312, driving: 96, driveShare: 21, other: 60,
    work: "$18,940", callbacks: "1 of 61", note: 'Also does quotes and phone calls. 60 of his "other" hours are office work.',
  },
  {
    name: "Minh Tran", role: "Plumber", avatarClass: "bg-tm-cta!", share: 79, hours: 356, driving: 71, driveShare: 16, other: 25,
    work: "$16,110", callbacks: "3 of 58", note: "Most of the drain jobs. Two of the call-backs were the same blocked drain in Milton.",
  },
];

export const repeatDue: { work: string; customer: string; due: string; dueTone: "warning" | "neutral"; value: string; action: string }[] = [
  { work: "Backflow test (yearly)", customer: "14 customers", due: "Due this month", dueTone: "warning", value: "$3,080", action: "Text all 14" },
  { work: "Hot water over 8 years old", customer: "9 customers", due: "Likely to fail soon", dueTone: "neutral", value: "$12,780", action: "Offer a check" },
  { work: "Grease trap (every 6 weeks)", customer: "Hamilton Cafe", due: "Due 15 Dec", dueTone: "warning", value: "$640", action: "Book it" },
  { work: "Annual gas check", customer: "6 customers", due: "Due in January", dueTone: "neutral", value: "$1,080", action: "Remind in Jan" },
];

export const repeatQuiet: [string, string, string][] = [
  ["Milton Court BC", "14 jobs · last in Oct", "$8,420"],
  ["George Hall", "4 jobs · 3 rentals · last in Oct", "$1,960"],
  ["Belinda Ross", "3 jobs · last 14 months ago", "$1,410"],
  ["Coorparoo Dental", "5 jobs · last 13 months ago", "$2,150"],
];