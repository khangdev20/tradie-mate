import type { CustomerDetail, CustomerSummary } from '../api/facade'
import { formatAUD, relativeTime } from '../format'

/** API customer -> the shape the existing directory row/detail already takes. */
export type CustomerRow = {
  id: string
  name: string
  suburb: string
  source: string
  jobs: number
  spent: number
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
    jobs: c.jobsCount,
    spent: c.spentCents / 100,
    last: c.lastJobAt ? relativeTime(c.lastJobAt) : '–',
    phone: c.phone,
    email: detail?.email ?? '',
    note: detail?.notes ?? '',
  }
}

export function customerSpentLabel(cents: number): string {
  return cents ? formatAUD(cents) : '–'
}