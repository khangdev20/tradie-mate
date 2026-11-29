"use client";

import { useState } from "react";
import {
  DashCard,
  DataRow,
  DataTable,
  DetailPanel,
  Eyebrow,
  FilterChipCount,
  LeaderRow,
  SampleAction,
  SearchInput,
  TableScroll,
  type Column,
  Avatar,
  ButtonLink,
  StatusText,
} from "@tradiemate/ui";
import { customers } from "../_data/customers";

const filters = {
  All: () => true,
  "From website": (customer: Customer) => customer.source === "Website",
  Repeat: (customer: Customer) => customer.jobs >= 3,
  Owing: (customer: Customer) => customer.balance === "Owing",
};
type Customer = (typeof customers)[number];
type Filter = keyof typeof filters;

const columns: Column[] = [
  { header: "Customer" }, { header: "Source" }, { header: "Jobs", numeric: true },
  { header: "Spent", numeric: true }, { header: "Last job" },
];

export function CustomerDirectory() {
  const [filter, setFilter] = useState<Filter>("All");
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<string>(customers[0].name);
  const search = query.trim().toLowerCase();
  const visible = customers.filter((customer) => filters[filter](customer) &&
    [customer.name, customer.suburb, customer.phone, customer.phone.replaceAll(" ", "")].some((value) => value.toLowerCase().includes(search)));
  const selected = visible.find(({ name }) => name === selection) ?? visible[0];

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <SearchInput type="search" label="Search customers" placeholder="Search name, suburb or phone" className="w-[285px]!" value={query} onChange={(event) => setQuery(event.target.value)} />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Customer filters">
          {(Object.keys(filters) as Filter[]).map((label) => (
            <FilterChipCount key={label} selected={label === filter} onSelect={() => setFilter(label)}
              count={customers.filter(filters[label]).length}>{label}</FilterChipCount>
          ))}
        </div>
      </div>
      <div className="mt-5 flex flex-col items-start gap-6 xl:flex-row">
        <div className="w-full min-w-0 flex-1">
          <TableScroll label="Customer directory">
            <DataTable columns={columns} label="Customers" className="min-w-[540px]">
              {visible.map((customer) => (
                <DataRow key={customer.name} columns={columns} selected={selected?.name === customer.name} onSelect={() => setSelection(customer.name)}
                  cells={[
                    <span className="flex items-center gap-3" key={customer.name}>
                      <Avatar name={customer.name} tone="soft" size={40} />
                      <span>
                        <span className="block font-medium">{customer.name}</span>
                        <span className="block text-[13px] text-tm-muted">{customer.suburb}</span>
                        {customer.balance ? <StatusText tone="warning">{customer.balance}</StatusText> : null}
                      </span>
                    </span>,
                    customer.source, customer.jobs, customer.spent ? `$${customer.spent.toLocaleString("en-AU")}` : "–", customer.last,
                  ]} />
              ))}
            </DataTable>
          </TableScroll>
          {!visible.length ? <p role="status" className="p-4 text-tm-muted">No customers match your search.</p> : null}
        </div>
        {selected ? <DetailPanel label="Customer details"><CustomerDetails customer={selected} /></DetailPanel> : null}
      </div>
    </>
  );
}

function CustomerDetails({ customer }: { customer: Customer }) {
  return (
    <DashCard>
      <div className="flex items-center gap-3">
        <Avatar name={customer.name} size={48} tone="soft" className="bg-tm-surface!" />
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{customer.name}</h2>
          <p className="text-[13px] text-tm-muted">{customer.suburb} · {customer.source}</p>
        </div>
      </div>
      <div className="mt-4 border-t border-dashed border-tm-hairline-strong pt-3 leading-6">
        <p>{customer.phone}</p>
        <p className="break-all text-tm-muted">{customer.email}</p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <ButtonLink href="/dashboard/schedule" size="sm">New job</ButtonLink>
        <SampleAction variant="secondary" size="sm">Send text</SampleAction>
      </div>
      {customer.note ? <p className="mt-4 rounded-tm-control bg-tm-surface p-3 text-[13px] text-tm-muted"><strong className="font-semibold text-tm-ink">Note.</strong> {customer.note}</p> : null}
      <Eyebrow className="mb-1 mt-4">HISTORY</Eyebrow>
      {customer.history.length ? customer.history.map(([date, job, status]) => (
        <LeaderRow key={date} label={<><span className="mr-2 text-tm-muted">{date}</span>{job}</>}
          value={<StatusText className="whitespace-nowrap text-[13px]!" tone={status.includes("owing") ? "warning" : status.includes("paid") || status === "Booked" ? "positive" : "neutral"}>{status}</StatusText>} />
      )) : <p className="text-tm-muted">No jobs yet.</p>}
    </DashCard>
  );
}
