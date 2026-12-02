// Sample data for the Quotes board (design/SiteQuotes.dc.html).
// Prototype only — no API (ADR-0033).

export const quoteMetrics: { label: string; value: string; note: string; noteTone?: "up" | "down" }[] = [
  { label: "Win rate this month", value: "34%", note: "↓ from 41% in October", noteTone: "down" },
  { label: "Waiting on a yes", value: "$18,640", note: "7 quotes" },
  { label: "Time to first reply", value: "2h 10m", note: "Average for new enquiries" },
  { label: "Average won quote", value: "$1,331", note: "Up from $1,120", noteTone: "up" },
];

export interface QuoteSample {
  name: string;
  job: string;
  amount: string;
  age: string;
  ageTone: "warning" | "neutral";
  status: string;
  statusTone: "positive" | "neutral";
  note?: string;
}

export const quotesUnopened: QuoteSample[] = [
  { name: "Mark Lim", job: "Gas cooktop · Ashgrove", amount: "$680.00", age: "Sent 8 days ago", ageTone: "warning", status: "Not opened", statusTone: "neutral", note: "Text went to 0417 889 205. Try a call." },
  { name: "Unit 4, 22 Lang Pde", job: "Blocked drain · Toowong", amount: "$300.00", age: "Sent 9 days ago", ageTone: "warning", status: "Not opened", statusTone: "neutral" },
];

export const quotesOpened: QuoteSample[] = [
  { name: "Tom Ridley", job: "Ensuite renovation · Bardon", amount: "$14,200.00", age: "6 days", ageTone: "warning", status: "Opened 3 times", statusTone: "positive", note: "Opened again last night at 9:40 pm. He is close to deciding." },
  { name: "Alex Patel", job: "Hot water replacement · Kelvin Grove", amount: "$2,450.00", age: "Today", ageTone: "neutral", status: "Opened", statusTone: "positive" },
  { name: "Hamilton Cafe", job: "Backflow test · Hamilton", amount: "$220.00", age: "7 days", ageTone: "warning", status: "Opened", statusTone: "positive" },
  { name: "Nora Brook", job: "Shower mixer · Paddington", amount: "$400.00", age: "2 days", ageTone: "neutral", status: "Opened", statusTone: "positive" },
  { name: "Jen Wallace", job: "Tap and toilet · Red Hill", amount: "$390.00", age: "Yesterday", ageTone: "neutral", status: "Opened", statusTone: "positive" },
];

export const quotesWon: [string, string][] = [
  ["Sarah Kowalski · hot water", "$2,380.00"],
  ["Milton Court BC · roof drain", "$540.00"],
  ["George Hall · 3 toilets", "$1,960.00"],
  ["Priya Nair · drain", "$220.00"],
  ["3 more", "$4,220.00"],
];

export const quotesFastReplies: { label: string; share: number; color: string }[] = [
  { label: "Within 1 hour", share: 58, color: "bg-tm-forest" },
  { label: "Same day", share: 37, color: "bg-tm-os-green-mid" },
  { label: "Next day or later", share: 19, color: "bg-tm-hairline-strong" },
];

export const quotesLost: { label: string; count: number; share: number }[] = [
  { label: "Price", count: 3, share: 99 },
  { label: "Went quiet", count: 2, share: 66 },
  { label: "Chose someone faster", count: 1, share: 33 },
];