"use client";

import { useRef, useState } from "react";
import {
  Avatar,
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
  Button,
  type Column,
} from "@tradiemate/ui";
import { useCustomers, useCustomer, useSaveCustomerNotes } from "../../../lib/queries/facade";
import { toCustomerRow, type CustomerRow } from "../../../lib/adapters/customers";
import { ConfirmDialog } from "../../../components/confirm";
import { ErrorState, LoadingState } from "../../../components/states";
import { LoadMore } from "../../../components/load-more";
import { usePanelSession } from "../../panel-session";

const filters = {
  All: () => true,
  "From website": (c: CustomerRow) => c.source === "WEBSITE",
  Repeat: (c: CustomerRow) => c.jobs >= 3,
};
type Filter = keyof typeof filters;

const spentColumn: Column = { header: "Spent", numeric: true, width: 80 };
const baseColumns: Column[] = [
  { header: "Customer" },
  { header: "Source", width: 96 },
  { header: "Jobs", numeric: true, width: 40 },
  { header: "Last job", width: 84 },
];

export function CustomerDirectory() {
  const customers = useCustomers();
  // Managers see no money (ADR-0042 D11): Business sends `spentCents: null` and the column is dropped.
  const showMoney = usePanelSession().role === "owner";
  const columns = showMoney ? [...baseColumns.slice(0, 3), spentColumn, baseColumns[3]!] : baseColumns;
  const [filter, setFilter] = useState<Filter>("All");
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<string | null>(null);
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
            count: rows.filter(filters[label]).length,
          }))}
          value={filter}
          onChange={setFilter}
        />
        <span className="text-[12px] text-tm-os-muted">Everyone you have worked for. Search and filters apply to the loaded customers only.</span>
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
                      ...(showMoney ? [customer.spent ? `$${customer.spent.toLocaleString("en-AU")}` : "–"] : []),
                      <span className="text-tm-os-muted" key="last">{customer.last}</span>,
                    ]} />
                ))}
              </DataTable>
            </Group>
          </TableScroll>
          {!customers.isLoading && !visible.length ? <p role="status" className="p-4 text-[13px] text-tm-os-muted">No customers match your search.</p> : null}
          {customers.data ? (
            <LoadMore loaded={rows.length} noun="customers" hasMore={!!customers.hasNextPage}
              loading={customers.isFetchingNextPage} onLoadMore={() => { void customers.fetchNextPage(); }} />
          ) : null}
        </div>
        {selectedRow ? <DetailPanel label="Customer details" className="xl:w-[324px]!"><CustomerDetails customer={selectedRow} /></DetailPanel> : null}
      </div>
    </DashboardPage>
  );
}

function CustomerDetails({ customer }: { customer: CustomerRow }) {
  const save = useSaveCustomerNotes();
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
      </Group>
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