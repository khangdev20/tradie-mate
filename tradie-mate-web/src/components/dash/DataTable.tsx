// Dashboard data table (design/SiteCustomers .th/.tr) + side detail panel.
// Semantic <table>; rows can be selectable buttons that drive a DetailPanel.
import type { ReactNode } from "react";
import { cn } from "../ds/cn";

export interface Column {
  /** header text */
  header: string;
  /** right-align numeric columns */
  numeric?: boolean;
  /** fixed width (px); omit for the flexible first column */
  width?: number;
}

interface DataTableProps {
  columns: Column[];
  /** caption for screen readers */
  label: string;
  children: ReactNode;
  className?: string;
}

export function DataTable({ columns, label, children, className }: DataTableProps) {
  return (
    <table className={cn("w-full border-collapse text-[14px]", className)}>
      <caption className="sr-only">{label}</caption>
      <thead>
        <tr className="border-b border-tm-hairline-strong text-tm-muted">
          {columns.map((c, i) => (
            <th
              key={c.header}
              scope="col"
              style={c.width ? { width: c.width } : undefined}
              className={cn("px-4 pb-2.5 text-[13px] font-normal", c.numeric ? "text-right" : "text-left", i === 0 && "pl-4")}
            >
              {c.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

interface DataRowProps {
  /** one <td> per column, in order */
  cells: ReactNode[];
  columns: Column[];
  selected?: boolean;
  /** makes the whole row a button (sets aria-selected) */
  onSelect?: () => void;
  href?: string;
}

/** A table row. Selectable rows highlight with fill + aria-selected (not colour only). */
export function DataRow({ cells, columns, selected, onSelect, href }: DataRowProps) {
  const interactive = !!(onSelect || href);
  return (
    <tr
      aria-selected={interactive ? !!selected : undefined}
      className={cn(
        "border-b border-tm-hairline",
        selected && "bg-tm-fill",
        interactive && "cursor-pointer hover:bg-tm-fill focus-within:bg-tm-fill",
      )}
    >
      {cells.map((cell, i) => {
        const c = columns[i]!;
        const inner =
          i === 0 && interactive ? (
            href ? (
              <a href={href} className="block min-h-14 w-full py-2 outline-none">
                {cell}
              </a>
            ) : (
              <button type="button" onClick={onSelect} className="block min-h-14 w-full py-2 text-left outline-none">
                {cell}
              </button>
            )
          ) : (
            cell
          );
        return (
          <td
            key={i}
            style={c.width ? { width: c.width } : undefined}
            className={cn("px-4 align-middle", c.numeric ? "text-right tabular-nums" : "text-left", !interactive && "min-h-14 py-3.5")}
          >
            {inner}
          </td>
        );
      })}
    </tr>
  );
}

/** 340px panel beside a table showing the selected row's detail. */
export function DetailPanel({ children, className }: { children: ReactNode; className?: string }) {
  return <aside className={cn("w-[340px] shrink-0", className)}>{children}</aside>;
}
