import type { InvoiceListItem, PaymentsSummary } from '../api/facade'
import { formatAUD, formatDate } from '../format'

export type InvoiceRow = {
  id: string
  number: string
  customer: string
  /** Person on the invoice's job (ADR-0042 B1); "—" when nobody is assigned. */
  tradie: string
  amount: string
  status: string
  tone: 'danger' | 'positive' | 'warning' | 'neutral'
  when: string
  overdue: boolean
}

const STATUS: Record<string, { label: string; tone: InvoiceRow['tone'] }> = {
  OVERDUE: { label: 'Overdue', tone: 'danger' },
  PAID: { label: 'Paid', tone: 'positive' },
  SENT: { label: 'Sent', tone: 'warning' },
  DRAFT: { label: 'Draft', tone: 'neutral' },
  VOID: { label: 'Void', tone: 'neutral' },
}

export function toInvoiceRow(i: InvoiceListItem): InvoiceRow {
  const s = STATUS[i.status] ?? { label: i.status, tone: 'neutral' as const }
  const when = i.paidAt ? `Paid ${formatDate(i.paidAt)}` : i.dueAt ? `Due ${formatDate(i.dueAt)}` : 'Not sent'
  return {
    id: i.id,
    number: i.number,
    customer: i.customerName ?? '—',
    tradie: i.profileName ?? '—',
    amount: formatAUD(i.totalCents),
    status: s.label,
    tone: s.tone,
    when,
    overdue: i.status === 'OVERDUE',
  }
}

export type PaymentMetric = { label: string; value: string; note: string; warn?: boolean }

export function toPaymentMetrics(s: PaymentsSummary): PaymentMetric[] {
  return [
    { label: 'Owed to you', value: formatAUD(s.owedCents), note: 'Outstanding invoices' },
    { label: 'Overdue', value: formatAUD(s.overdueCents), note: 'Past due', warn: true },
    { label: 'Paid this month', value: formatAUD(s.paidThisMonthCents), note: `GST ${formatAUD(s.gstCents)} included` },
    {
      label: 'Next payout',
      value: s.nextPayoutCents == null ? '–' : formatAUD(s.nextPayoutCents),
      note: s.nextPayoutAt ? formatDate(s.nextPayoutAt) : 'No payout scheduled',
    },
  ]
}