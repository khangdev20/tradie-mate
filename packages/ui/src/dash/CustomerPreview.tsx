import type { ReactNode } from "react";
import { Avatar } from "../ds/Status";
import { Icon } from "../ds/Icon";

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
