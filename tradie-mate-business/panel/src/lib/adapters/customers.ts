import type { CustomerDetail, CustomerSummary } from '../api/facade'
import { formatAUD, relativeTime } from '../format'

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