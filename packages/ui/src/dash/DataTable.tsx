// Dashboard data table (design/SiteCustomers .th/.tr) + side detail panel.
// Semantic <table>; rows can be selectable buttons that drive a DetailPanel.
import type { ReactNode } from "react";
import { cn, focusRing } from "../ds/cn";

export interface Column {
  /** header text */
  header: string;
  /** right-align numeric columns */
  numeric?: boolean;
  /** fixed width (px); omit for the flexible first column */
  width?: number;
  /** keep the header for screen readers only (board shows an empty th) */
  srOnly?: boolean;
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
    <table className={cn("tm-table w-full border-collapse text-[14px]", className)}>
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
              {c.srOnly ? <span className="sr-only">{c.header}</span> : c.header}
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
  /** makes the first cell a row selection button */
  onSelect?: () => void;
  href?: string;
}

/** A table row. Its first cell can provide a selection button or a link. */
export function DataRow({ cells, columns, selected, onSelect, href }: DataRowProps) {
  const interactive = !!(onSelect || href);
  return (
    <tr
      data-interactive={interactive}
      data-selected={!!selected}
      className={cn(
        "tm-tr border-b border-tm-hairline",
        selected && "bg-tm-fill",
        interactive && "cursor-pointer hover:bg-tm-fill focus-within:bg-tm-fill",
      )}
    >
      {cells.map((cell, i) => {
        const c = columns[i]!;
        const inner =
          i === 0 && interactive ? (
            href ? (
              <a href={href} aria-current={selected ? "true" : undefined} className={cn("tm-rowbtn block min-h-14 w-full rounded-sm py-2", focusRing)}>
                {cell}
              </a>
            ) : (
              <button type="button" onClick={onSelect} aria-pressed={!!selected} className={cn("tm-rowbtn block min-h-14 w-full rounded-sm py-2 text-left", focusRing)}>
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
            className={cn("px-4 align-middle", interactive && i === 0 && "tm-td-interactive", c.numeric ? "text-right tabular-nums" : "text-left", !interactive && "min-h-14 py-3.5")}
          >
            {inner}
          </td>
        );
      })}
    </tr>
  );
}

/** 340px panel beside a table showing the selected row's detail. */
export function DetailPanel({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return <aside aria-label={label} className={cn("w-full min-w-0 xl:w-[340px] xl:shrink-0", className)}>{children}</aside>;
}
