import type { CustomerDetail, CustomerJob, CustomerSummary } from '../api/facade'
import { formatAUD, formatDay, relativeTime } from '../format'

/** API customer -> the shape the existing directory row/detail already takes. */
export type CustomerRow = {
  id: string
  name: string
  suburb: string
  /** Raw Core enum, e.g. `WEBSITE`; filter on this. */
  source: string
  /** Readable label for display (ADR-0042 D7). */
  sourceLabel: string
  jobs: number
  /** Dollars; null when the role may not see money (ADR-0042 D11). */
  spent: number | null
  /** Unpaid balance and its overdue part in cents; null for managers (ADR-0042 B2). */
  owedCents: number | null
  overdueCents: number | null
  last: string
  phone: string
  email: string
  note: string
}

export function toCustomerRow(c: CustomerSummary, detail?: CustomerDetail): CustomerRow {
  return {
    id: c.id,
    name: c.name,
    suburb: c.suburb ?? '',
    source: c.source,
    sourceLabel: customerSourceLabel(c.source),
    jobs: c.jobsCount,
    spent: c.spentCents == null ? null : c.spentCents / 100,
    owedCents: c.owedCents ?? null,
    overdueCents: c.overdueCents ?? null,
    last: c.lastJobAt ? relativeTime(c.lastJobAt) : '–',
    phone: c.phone,
    email: detail?.email ?? '',
    note: detail?.notes ?? '',
  }
}

const SOURCE_LABELS: Record<string, string> = {
  MANUAL: 'Added by you',
  PHONE_CALL: 'Phone call',
  CUSTOMER_BOOKING: 'Booking',
  REFERRAL: 'Referral',
  WEBSITE: 'Website',
}

/** Core `job_source` enum -> words. Unknown values read as "Other", never as a raw enum. */
export function customerSourceLabel(source: string): string {
  return SOURCE_LABELS[source] ?? 'Other'
}

export function customerSpentLabel(cents: number): string {
  return cents ? formatAUD(cents) : '–'
}

/** One row of a customer's history (ADR-0042 B1). Invoice amounts are null for managers. */
export type CustomerHistoryRow = {
  id: string
  title: string
  status: string
  /** "Scheduled 4 Dec", "Done 8 Dec", or "—". */
  when: string
  invoiceNumber: string | null
  invoiceStatus: string | null
  /** Formatted amount; null when there is no invoice or the role may not see money. */
  amount: string | null
  /** Formatted owed balance; null when there is no invoice or the role may not see money. */
  owed: string | null
}

export function toCustomerHistoryRow(j: CustomerJob): CustomerHistoryRow {
  const when = j.completedAt
    ? `Done ${formatDay(j.completedAt)}`
    : j.scheduledAt
      ? `Scheduled ${formatDay(j.scheduledAt)}`
      : '—'
  return {
    id: j.jobId,
    title: j.title,
    status: j.status,
    when,
    invoiceNumber: j.invoice?.number ?? null,
    invoiceStatus: j.invoice?.status ?? null,
    amount: j.invoice && j.invoice.totalCents != null ? formatAUD(j.invoice.totalCents) : null,
    owed: j.invoice && j.invoice.owedCents != null ? formatAUD(j.invoice.owedCents) : null,
  }
}