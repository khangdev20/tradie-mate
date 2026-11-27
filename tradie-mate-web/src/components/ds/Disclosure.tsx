import type { ReactNode } from "react";
import { cn, focusRing } from "./cn";
import { Icon } from "./Icon";

interface FaqItemProps {
  question: string;
  children: ReactNode;
  defaultOpen?: boolean;
}

/** Native <details>: keyboard and screen readers work without JS. */
export function FaqItem({ question, children, defaultOpen }: FaqItemProps) {
  return (
    <details className="tm-details border-t border-dashed border-tm-hairline-strong first:border-t-0" open={defaultOpen}>
      <summary className={cn("flex min-h-14 cursor-pointer items-center justify-between gap-5 py-3.5 text-[18px] font-semibold tracking-[-0.3px]", focusRing)}>
        {question}
        <Icon name="chevronDown" size={22} className="tm-chevron shrink-0 text-tm-muted" />
      </summary>
      <div className="max-w-[720px] pb-[18px] text-tm-body text-tm-muted">{children}</div>
    </details>
  );
}

export function Faq({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("border-y border-dashed border-tm-hairline-strong", className)}>{children}</div>;
}
