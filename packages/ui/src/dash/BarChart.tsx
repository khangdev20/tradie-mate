"use client";

// Dashboard bar chart (design/SiteTraffic SVG). Green bars, dashed grid, axis labels.
// Decorative SVG with role="img"; the summary numbers live in text beside it.
import { cn } from "../ds/cn";

export interface Bar {
  /** x-axis label; blank string = unlabelled tick */
  label: string;
  value: number;
}

interface BarChartProps {
  bars: Bar[];
  /** spoken summary of the whole chart */
  ariaLabel: string;
  height?: number;
  ceiling?: number;
  unit?: "dollars";
  /** draw the final bar in forest (SiteReports current week) */
  highlightLast?: boolean;
  className?: string;
}

export function BarChart({ bars, ariaLabel, height = 190, ceiling, unit, highlightLast, className }: BarChartProps) {
  const max = Math.max(...bars.map((b) => b.value), 1);
  const top = Math.max(ceiling ?? 0, Math.ceil(max / 10) * 10);
  const format = (value: number) => unit === "dollars" ? `$${value >= 1000 ? `${value / 1000}k` : value}` : value;
  const W = 632;
  const n = bars.length;
  const bw = (W - 36) / n;
  const gap = Math.min(6, bw * 0.3);

  return (
    <svg
      viewBox={`0 -8 ${W} ${height + 30}`}
      width="100%"
      role="img"
      aria-label={ariaLabel}
      className={cn("block", className)}
      style={{ stroke: "none", fill: "none" }}
    >
      {[0, 0.5, 1].map((f) => {
        const y = height - height * f;
        return (
          <g key={f}>
            <line x1={36} x2={W} y1={y} y2={y} stroke="var(--tm-os-control-line)" strokeDasharray="3 4" />
            <text x={0} y={y + 4} fontSize={12} fill="var(--tm-muted)" style={{ fontFamily: "Inter, sans-serif" }}>
              {format(Math.round(top * f))}
            </text>
          </g>
        );
      })}
      {bars.map((b, i) => {
        const h = Math.max(2, (b.value / top) * height);
        const x = 36 + i * bw + gap / 2;
        return (
          <g key={i}>
            <rect x={x} y={height - h} width={bw - gap} height={h} rx={3} fill={highlightLast && i === n - 1 ? "var(--tm-forest)" : "var(--tm-cta)"}>
              <title>{format(b.value)}</title>
            </rect>
            {b.label ? (
              <text x={x + (bw - gap) / 2} y={height + 18} textAnchor="middle" fontSize={12} fill="var(--tm-muted)" style={{ fontFamily: "Inter, sans-serif" }}>
                {b.label}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
