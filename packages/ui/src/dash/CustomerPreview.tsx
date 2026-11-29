import type { ReactNode } from "react";
import { Avatar } from "../ds/Status";
import { Icon } from "../ds/Icon";
import { cn } from "../ds/cn";

export function WebsiteAddress({ children }: { children: ReactNode }) {
  return <p className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-tm-fill-button px-3 text-[13px]"><Icon name="lock" size={14} />{children}</p>;
}

export function BusinessBadge() {
  return <Avatar name="Dave Plumbing" size={40} className="rounded-lg! bg-tm-workspace!" />;
}

export function MessageBubble({ children, date, linkPreview }: { children: ReactNode; date: string; linkPreview?: ReactNode }) {
  return (
    <li className="space-y-2">
      <p className="text-center text-[12px] text-tm-muted">{date}</p>
      <p className="max-w-[92%] rounded-2xl rounded-bl-sm bg-tm-fill-button px-4 py-3 text-tm-small leading-snug">{children}</p>
      {linkPreview}
    </li>
  );
}

const roads = [
  "left-0 top-[20%] h-[8%] w-[39%]", "left-[33%] top-[20%] h-[57%] w-[6%]",
  "left-[33%] top-[70%] h-[8%] w-[37%]", "left-[64%] top-[39%] h-[39%] w-[6%]",
  "left-[64%] top-[39%] h-[8%] w-[36%]", "left-[13%] top-0 h-[53%] w-[4%]",
  "left-[13%] top-[48%] h-[5%] w-[40%]", "left-[49%] top-[48%] h-[52%] w-[4%]",
];
const journey = [
  "left-[17%] top-[23%] h-[4px] w-[19%]", "left-[36%] top-[23%] h-[51%] w-[4px]",
  "left-[36%] top-[73%] h-[4px] w-[32%]", "left-[67%] top-[43%] h-[31%] w-[4px]",
  "left-[67%] top-[43%] h-[4px] w-[15%]",
];

export function TrackingMap({ className }: { className?: string }) {
  return (
    <div role="img" aria-label="Illustrated map showing Dave’s van approaching your address" className={cn("relative h-[300px] overflow-hidden bg-tm-fill-button", className)}>
      {roads.map((road) => <span aria-hidden key={road} className={cn("absolute bg-tm-surface", road)} />)}
      {journey.map((part) => <span aria-hidden key={part} className={cn("absolute bg-tm-workspace", part)} />)}
      <span aria-hidden className="absolute left-[17%] top-[24%] grid size-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-tm-surface bg-tm-ink text-tm-surface"><Icon name="navigate" size={18} /></span>
      <span aria-hidden className="absolute left-[82%] top-[44%] grid size-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-tm-surface bg-tm-workspace text-tm-surface"><Icon name="mapPin" size={18} /></span>
    </div>
  );
}
