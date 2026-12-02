// Sample data for the Reports board (design/SiteReports.dc.html).
// Prototype only — no API (ADR-0033).

export const weeklyRevenue = [1820, 2140, 2380, 2210, 2650, 2890, 2540, 3010, 2780, 3120, 3340, 2960, 3210];

export const revenueByPerson: [string, number][] = [
  ["Dave Mitchell", 20010],
  ["Minh Tran", 12480],
  ["Jess Rowe (quotes won)", 2560],
];

export const reportMetrics: { label: string; value: string; note: string; noteTone?: "up" | "down" }[] = [
  { label: "Revenue", value: "$35,050", note: "+14% on last quarter", noteTone: "up" },
  { label: "Jobs done", value: "118", note: "+9 on last quarter", noteTone: "up" },
  { label: "Average job", value: "$295", note: "+$12", noteTone: "up" },
  { label: "Repeat customers", value: "41%", note: "-3 points", noteTone: "down" },
];