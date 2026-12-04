import type { EnquiryListItem, TemplateListItem, TrafficSummaryResponse } from '../api/website'
import { formatAUD, relativeTime } from '../format'

// —— Enquiries (ADR-0042 B3) ——
export type EnquiryRow = {
  id: string
  name: string
  kind: 'booking' | 'quote'
  kindLabel: string
  status: 'new' | 'replied' | 'quoted' | 'booked' | 'closed' | 'spam'
  statusLabel: string
  statusTone: 'positive' | 'neutral' | 'warning' | 'danger'
  phone: string | null
  /** First 120 chars of the message; null when redacted. No suburb (deferred, ADR-0042 §6). */
  preview: string | null
  received: string
  photoCount: number
}

const ENQUIRY_STATUS: Record<EnquiryRow['status'], { label: string; tone: EnquiryRow['statusTone'] }> = {
  new: { label: 'New', tone: 'positive' },
  replied: { label: 'Replied', tone: 'neutral' },
  quoted: { label: 'Quoted', tone: 'warning' },
  booked: { label: 'Booked', tone: 'positive' },
  closed: { label: 'Closed', tone: 'neutral' },
  spam: { label: 'Spam', tone: 'danger' },
}

export function toEnquiryRow(e: EnquiryListItem): EnquiryRow {
  const s = ENQUIRY_STATUS[e.status]
  return {
    id: e.id,
    name: e.name ?? 'Someone',
    kind: e.kind,
    kindLabel: e.kind === 'booking' ? 'Booking request' : 'Quote request',
    status: e.status,
    statusLabel: s.label,
    statusTone: s.tone,
    phone: e.phone,
    preview: e.messagePreview ?? null,
    received: relativeTime(e.createdAt),
    photoCount: e.photoCount,
  }
}

// —— Traffic (ADR-0042 B3) ——
export type TrafficPoint = { label: string; value: number }
/** The per-day series, zero-filled by Core. The Panel only formats labels; it never derives figures. */
export function trafficSeries(series: TrafficSummaryResponse['series']): TrafficPoint[] {
  if (!series) return []
  return series.map((p) => {
    const d = new Date(`${p.date}T00:00:00Z`)
    return { label: d.toLocaleDateString('en-AU', { timeZone: 'UTC', day: 'numeric', month: 'short' }), value: p.visits }
  })
}

// —— Templates (ADR-0042 B3, decision 7) ——
export type TemplateCard = {
  id: string
  name: string
  trades: string[]
  description: string | null
  /**
   * Price label. Free templates read "Free". Paid templates show the price with NO "inc GST" label:
   * the checkout sends `priceCents` straight to Stripe with no GST line, so GST-inclusivity is not
   * confirmed (ADR-0042 decision 7).
   */
  priceLabel: string
  owned: boolean
  current: boolean
}

export function toTemplateCard(t: TemplateListItem): TemplateCard {
  const priceLabel = t.tier === 'free' || t.priceCents === 0 ? 'Free' : formatAUD(t.priceCents)
  return {
    id: t.id,
    name: t.name,
    trades: t.trades,
    description: t.description,
    priceLabel,
    owned: t.owned,
    current: t.current,
  }
}
