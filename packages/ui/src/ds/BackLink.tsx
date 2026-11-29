import Link from "next/link";
import type { ReactNode } from "react";
import { cn, focusRing } from "./cn";
import { Icon } from "./Icon";

interface BackLinkProps {
  href: string;
  children: ReactNode;
}

/** "‹ Back to results" */
export function BackLink({ href, children }: BackLinkProps) {
  return (
    <Link href={href} className={cn("inline-flex min-h-11 items-center gap-2 text-tm-small text-tm-muted hover:text-tm-ink", focusRing)}>
      <Icon name="chevronLeft" size={18} />
      {children}
    </Link>
  );
}
