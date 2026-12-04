"use client";

import { useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Avatar,
  Button,
  ButtonLink,
  DataRow,
  DataTable,
  DashboardPage,
  DetailPanel,
  Group,
  SampleAction,
  SearchInput,
  Segmented,
  TableScroll,
  cn,
  focusRing,
  type Column,
} from "@tradiemate/ui";
import { useCustomers, useCustomer, useCustomerJobs, useSaveCustomerNotes } from "../../../lib/queries/facade";
import { toCustomerRow, toCustomerHistoryRow, type CustomerRow } from "../../../lib/adapters/customers";
import { ConfirmDialog } from "../../../components/confirm";
import { EmptyState, ErrorState, LoadingState } from "../../../components/states";
import { LoadMore } from "../../../components/load-more";
import { formatAUD } from "../../../lib/format";
import { usePanelSession } from "../../panel-session";

// Client-side filters over the loaded rows. "Owing" is server-side (ADR-0042 B2), handled separately.
const filters = {
  All: () => true,
  "From website": (c: CustomerRow) => c.source === "WEBSITE",
  Repeat: (c: CustomerRow) => c.jobs >= 3,
};
type Filter = keyof typeof filters;

const spentColumn: Column = { header: "Spent", numeric: true, width: 80 };
const owingColumn: Column = { header: "Owing", numeric: true, width: 92 };
const baseColumns: Column[] = [
  { header: "Customer" },
  { header: "Source", width: 96 },
  { header: "Jobs", numeric: true, width: 40 },
  { header: "Last job", width: 84 },
];

export function CustomerDirectory() {
  // Managers see no money (ADR-0042 D11): Business sends `spentCents: null`; money columns are dropped.
  const showMoney = usePanelSession().role === "owner";
  const [filter, setFilter] = useState<Filter>("All");
  // "Owing" filters on the server so paging over a large book stays correct (ADR-0042 B2).
  const [owingOnly, setOwingOnly] = useState(false);
  const customers = useCustomers(owingOnly && showMoney);
  const columns = showMoney
    ? [...baseColumns.slice(0, 3), owingColumn, spentColumn, baseColumns[3]!]
    : baseColumns;
  const [query, setQuery] = useState("");
  // Deep link from "View customer" on Quotes: preselect this id when present (ADR-0042 B1).
  const linkedCustomer = useSearchParams().get("customer");
  const [selection, setSelection] = useState<string | null>(linkedCustomer);
  const search = query.trim().toLowerCase();
  const rows = customers.items.map((c) => toCustomerRow(c));
  const visible = rows.filter((c) => filters[filter](c) &&
    [c.name, c.suburb, c.phone, c.phone.replaceAll(" ", "")].some((v) => v.toLowerCase().includes(search)));
  const selected = visible.find((c) => c.id === selection) ?? visible[0];
  const detail = useCustomer(selected?.id);
  const selectedRow = selected
    ? { ...selected, email: detail.data?.email ?? '', note: detail.data?.notes ?? '' }
    : undefined;

  return (
    <DashboardPage
      currentHref="/dashboard/customers"
      title="Customers"
      actions={
        <>
          <SearchInput type="search" label="Search customers" placeholder="Search name, suburb or phone" value={query} onChange={(event) => setQuery(event.target.value)} />
          <SampleAction size="sm" variant="secondary">Export CSV</SampleAction>
          <SampleAction size="sm" icon="plus">Add customer</SampleAction>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label="Customer filters"
          className="w-fit"
          options={(Object.keys(filters) as Filter[]).map((label) => ({
            value: label,
            label,
          }))}
          value={filter}
          onChange={setFilter}
        />
        {showMoney ? (
          <button
            type="button"
            aria-pressed={owingOnly}
            data-on={owingOnly}
            onClick={() => setOwingOnly((v) => !v)}
            className={cn(
              "tm-chip inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-[13px] font-medium whitespace-nowrap transition-colors",
              owingOnly ? "bg-tm-ink text-white" : "bg-tm-fill-button text-tm-ink hover:bg-tm-hairline",
              focusRing,
            )}
          >
            Owing
          </button>
        ) : null}
        <span className="text-[12px] text-tm-os-muted">Everyone you have worked for. Search and the other filters apply to the loaded customers only.</span>
      </div>
      {customers.isLoading && <LoadingState label="Loading customers" />}
      {customers.error && <ErrorState message={customers.error.message} onRetry={() => customers.refetch()} />}
      <div className="mt-3.5 flex flex-col items-start gap-4 xl:flex-row">
        <div className="w-full min-w-0 flex-1">
          <TableScroll label="Customer directory">
            <Group as="div" className="overflow-x-auto!">
              <DataTable columns={columns} label="Customers" className="tm-rows-44 min-w-[540px]">
                {visible.map((customer) => (
                  <DataRow key={customer.id} columns={columns} selected={selected?.id === customer.id} onSelect={() => setSelection(customer.id)}
                    cells={[
                      <span className="flex min-w-0 items-center gap-2.5" key={customer.id}>
                        <Avatar name={customer.name} tone="soft" size={28} />
                        <span className="min-w-0">
                          <span className="block truncate font-medium leading-4">{customer.name}</span>
                          <span className="block truncate text-[12px] leading-[15px] text-tm-os-muted">{customer.suburb}</span>
                        </span>
                      </span>,
                      <span className="text-tm-os-muted" key="source">{customer.sourceLabel}</span>,
                      customer.jobs,
                      ...(showMoney ? [
                        <span key="owing" className={customer.overdueCents ? "font-medium text-tm-danger-text" : "text-tm-os-muted"}>
                          {customer.owedCents ? formatAUD(customer.owedCents) : "–"}
                        </span>,
                        customer.spent != null ? formatAUD(Math.round(customer.spent * 100)) : "–",
                      ] : []),
                      <span className="text-tm-os-muted" key="last">{customer.last}</span>,
                    ]} />
                ))}
              </DataTable>
            </Group>
          </TableScroll>
          {!customers.isLoading && !visible.length ? (
            <EmptyState title="No customers match" message="Try another search or clear the filters." />
          ) : null}
          {customers.data ? (
            <LoadMore loaded={rows.length} noun="customers" hasMore={!!customers.hasNextPage}
              loading={customers.isFetchingNextPage} onLoadMore={() => { void customers.fetchNextPage(); }} />
          ) : null}
        </div>
        {selectedRow ? <DetailPanel label="Customer details" className="xl:w-[324px]!"><CustomerDetails customer={selectedRow} showMoney={showMoney} /></DetailPanel> : null}
      </div>
    </DashboardPage>
  );
}

function CustomerDetails({ customer, showMoney }: { customer: CustomerRow; showMoney: boolean }) {
  const save = useSaveCustomerNotes();
  const history = useCustomerJobs(customer.id);
  const historyRows = history.items.map(toCustomerHistoryRow);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(customer.note);
  // One Idempotency-Key per save intent, reused if the same save is retried (ADR-0042 D8).
  const intentKey = useRef("");
  return (
    <div className="w-full min-w-0">
      <Group aria-label={customer.name}>
        <div className="flex items-center gap-3 px-3.5 pt-4 pb-3">
          <Avatar name={customer.name} size={44} tone="soft" />
          <div className="min-w-0">
            <h2 className="truncate text-[16px]! font-semibold leading-[22px]">{customer.name}</h2>
            <p className="truncate text-[13px] text-tm-os-muted">{customer.suburb} · {customer.sourceLabel}</p>
          </div>
        </div>
        <div className="flex gap-2 px-3.5 pb-3.5">
          <ButtonLink href="/dashboard/schedule" size="sm" className="flex-1">New job</ButtonLink>
          <SampleAction variant="secondary" size="sm" className="flex-1">Send text</SampleAction>
        </div>
        <div className="flex min-h-[34px] items-center gap-3 border-t border-tm-os-row-line px-3.5 py-[7px] text-[13px]">
          <span className="w-16 shrink-0 text-tm-os-muted">Phone</span>
          <span>{customer.phone}</span>
        </div>
        <div className="flex min-h-[34px] items-center gap-3 border-t border-tm-os-row-line px-3.5 py-[7px] text-[13px]">
          <span className="w-16 shrink-0 text-tm-os-muted">Email</span>
          <span className="min-w-0 truncate">{customer.email || '—'}</span>
        </div>
        {showMoney ? (
          <div className="flex min-h-[34px] items-center gap-3 border-t border-tm-os-row-line px-3.5 py-[7px] text-[13px]">
            <span className="w-16 shrink-0 text-tm-os-muted">Owes</span>
            <span className={customer.overdueCents ? "font-medium text-tm-danger-text" : ""}>
              {customer.owedCents == null ? '—' : customer.owedCents ? formatAUD(customer.owedCents) : 'Nothing owing'}
              {customer.overdueCents ? ` · ${formatAUD(customer.overdueCents)} overdue` : ''}
            </span>
          </div>
        ) : null}
      </Group>
      <section className="mt-3" aria-labelledby={`history-${customer.id}`}>
        <Group aria-label="History">
          <h3 id={`history-${customer.id}`} className="px-3.5 pt-3 pb-1 text-[13px]! font-semibold">History</h3>
          {history.isLoading ? <LoadingState label="Loading history" rows={2} /> : null}
          {history.error ? <ErrorState message={history.error.message} onRetry={() => history.refetch()} /> : null}
          {!history.isLoading && !history.error && !historyRows.length ? (
            <p role="status" className="px-3.5 pb-3 text-[13px] text-tm-os-muted">No past jobs yet.</p>
          ) : null}
          {historyRows.map((row) => (
            <div key={row.id} className="border-t border-tm-os-row-line px-3.5 py-2 text-[13px]">
              <div className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate font-medium">{row.title}</span>
                {row.amount ? <span className="shrink-0 tabular-nums">{row.amount}</span> : null}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-tm-os-muted">
                <span>{row.when}</span>
                {row.invoiceNumber ? (
                  <span>· {row.invoiceNumber} {row.invoiceStatus ? `(${row.invoiceStatus})` : ''}{row.owed && row.owed !== '$0.00' ? ` · ${row.owed} owing` : ''}</span>
                ) : null}
              </div>
            </div>
          ))}
          {history.data ? (
            <div className="px-3.5 pb-2">
              <LoadMore loaded={historyRows.length} noun="jobs" hasMore={!!history.hasNextPage}
                loading={history.isFetchingNextPage} onLoadMore={() => { void history.fetchNextPage(); }} />
            </div>
          ) : null}
        </Group>
      </section>
      <Group aria-label="Note" className="mt-3">
        <div className="px-3.5 py-[7px] text-[13px]">
          <p className="mb-0.5 text-tm-os-muted">Note</p>
          <p className="leading-[19px]">{customer.note || 'No note yet.'}</p>
          <Button size="sm" variant="secondary" className="mt-2" onClick={() => { intentKey.current = crypto.randomUUID(); setDraft(customer.note); setEditing(true); }}>
            {customer.note ? 'Edit note' : 'Add note'}
          </Button>
          {save.error && <p role="alert" className="mt-2 text-tm-danger-text">{save.error.message}</p>}
        </div>
      </Group>
      <ConfirmDialog
        open={editing}
        title="Save this note?"
        confirmLabel="Save note"
        pending={save.isPending}
        onCancel={() => setEditing(false)}
        onConfirm={() => save.mutate({ id: customer.id, notes: draft, idempotencyKey: intentKey.current }, { onSuccess: () => setEditing(false) })}
      >
        <label className="block">
          <span className="sr-only">Note for {customer.name}</span>
          <textarea
            className="mt-1 w-full rounded-tm-control border border-tm-hairline bg-tm-surface p-2 text-[13px]"
            rows={4}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
        Internal only. The customer does not see this note.
      </ConfirmDialog>
    </div>
  );
}