/** Money and date formatting. Money arrives as integer cents; GST comes from the API. */

export const BUSINESS_TZ = process.env.NEXT_PUBLIC_BUSINESS_TZ ?? 'Australia/Brisbane'

const aud = new Intl.NumberFormat('en-AU', {
  style: 'currency',
  currency: 'AUD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** Integer cents -> AUD string. Never recalculate GST here. */
export function formatAUD(cents: number): string {
  return aud.format((cents ?? 0) / 100)
}

/** Compact AUD for tiles (no decimals when whole). */
export function formatAUDCompact(cents: number): string {
  const dollars = (cents ?? 0) / 100
  return new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    minimumFractionDigits: dollars % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(dollars)
}

function toDate(iso: string | null | undefined): Date | null {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

/** UTC ISO -> business-timezone date, e.g. "4 Dec 2026". */
export function formatDate(iso: string | null | undefined): string {
  const d = toDate(iso)
  if (!d) return '—'
  return new Intl.DateTimeFormat('en-AU', { timeZone: BUSINESS_TZ, day: 'numeric', month: 'short', year: 'numeric' }).format(d)
}

/** UTC ISO -> business-timezone date + time, e.g. "4 Dec 2026, 2:05 pm". */
export function formatDateTime(iso: string | null | undefined): string {
  const d = toDate(iso)
  if (!d) return '—'
  return new Intl.DateTimeFormat('en-AU', {
    timeZone: BUSINESS_TZ, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(d)
}

/** Business-timezone weekday + day, e.g. "Thu 4 Dec". */
export function formatDay(iso: string | null | undefined): string {
  const d = toDate(iso)
  if (!d) return '—'
  return new Intl.DateTimeFormat('en-AU', { timeZone: BUSINESS_TZ, weekday: 'short', day: 'numeric', month: 'short' }).format(d)
}

/**
 * Calendar day (YYYY-MM-DD) in the business timezone, `offsetDays` from today (ADR-0042 D10).
 * Never derive a business day from `toISOString()`: that is the UTC day.
 */
export function businessDay(offsetDays = 0, now: Date = new Date()): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: BUSINESS_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  const date = new Date(`${today}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + offsetDays)
  return date.toISOString().slice(0, 10)
}

/** Coarse relative time for lists ("2h ago", "3d ago"). */
export function relativeTime(iso: string | null | undefined, now: Date = new Date()): string {
  const d = toDate(iso)
  if (!d) return '—'
  const secs = Math.round((now.getTime() - d.getTime()) / 1000)
  if (secs < 60) return 'just now'
  const mins = Math.round(secs / 60)
  if (mins < 60) return `${mins}m ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 30) return `${days}d ago`
  return formatDate(iso)
}