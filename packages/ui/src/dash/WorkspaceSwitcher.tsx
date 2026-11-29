"use client";

// Workspace switcher in the dashboard sidebar (design/Site* avatar + name + chevron).
import { useEffect, useId, useRef, useState } from "react";
import { cn, focusRing } from "../ds/cn";
import { Icon } from "../ds/Icon";

interface WorkspaceSwitcherProps {
  name: string;
  initials: string;
  /** e.g. "3 people" */
  meta: string;
  /** where "Settings / manage" leads; also the fallback link */
  href: string;
  /** Other workspaces to switch to (optional, prototype) */
  options?: Array<{ name: string; initials: string; href: string }>;
}

export function WorkspaceSwitcher({ name, initials, meta, href, options = [] }: WorkspaceSwitcherProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const menuItems = Array.from(popRef.current?.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]') ?? []);
    menuItems[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        btnRef.current?.focus();
        return;
      }
      const index = menuItems.indexOf(document.activeElement as HTMLAnchorElement);
      if (e.key === "Tab") {
        e.preventDefault();
        menuItems[(index + (e.shiftKey ? -1 : 1) + menuItems.length) % menuItems.length]?.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
        e.preventDefault();
        const next = e.key === "Home" ? 0 : e.key === "End" ? menuItems.length - 1
          : (index + (e.key === "ArrowUp" ? -1 : 1) + menuItems.length) % menuItems.length;
        menuItems[next]?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (!popRef.current || !btnRef.current) return;
      const t = e.target as Node;
      if (!popRef.current.contains(t) && !btnRef.current.contains(t)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  return (
    <div className="relative mt-4">
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
        className={cn("flex min-h-12 w-full items-center gap-2.5 rounded-[10px] bg-tm-surface px-3 text-left", focusRing)}
      >
        <span aria-hidden className="inline-flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-tm-workspace text-[11px] font-semibold text-white">
          {initials}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-medium leading-tight">{name}</span>
          <span className="block text-[12px] text-tm-muted leading-tight">{meta}</span>
        </span>
        <Icon name="chevronUpDown" size={18} className="text-tm-subtle" aria-hidden />
      </button>

      {open ? (
        <div
          ref={popRef}
          id={menuId}
          role="menu"
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-20 overflow-hidden rounded-[12px] border border-tm-hairline bg-tm-surface p-1"
        >
          {options.map((o) => (
            <a key={o.href} href={o.href} role="menuitem" tabIndex={-1} className={cn("flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-tm-small hover:bg-tm-fill", focusRing)}>
              <span aria-hidden className="inline-flex size-6 shrink-0 items-center justify-center rounded-[6px] bg-tm-workspace text-[10px] font-semibold text-white">
                {o.initials}
              </span>
              {o.name}
            </a>
          ))}
          <a href={href} role="menuitem" tabIndex={-1} className={cn("flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-tm-small text-tm-muted hover:bg-tm-fill", focusRing)}>
            <Icon name="settings" size={18} aria-hidden />
            Business settings
          </a>
        </div>
      ) : null}
    </div>
  );
}
