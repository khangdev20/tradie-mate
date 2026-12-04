import { and, asc, desc, eq, getTableColumns, gt, gte, inArray, isNull, lt, ne, or, sql, type SQL } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import type {
  AssignJobBody,
  CustomerDetail,
  CustomerJob,
  CustomerSummary,
  InvoiceListItem,
  LicenceStatus,
  Overview,
  PanelContextResponse,
  PaymentMethod,
  PaymentsSummary,
  QuoteListItem,
  QuotesSummary,
  ReportPeriod,
  ReportsSummary,
  ReviewListItem,
  ReviewsSummary,
  ScheduleResponse,
} from '@tradiemate/contracts'
import { db } from '../config/db'
import { auditLog } from '../db/schema/audit'
import { customers } from '../db/schema/customers'
import { tradeDocuments } from '../db/schema/documents'
import { invoices } from '../db/schema/invoices'
import { jobs } from '../db/schema/jobs'
import { expenses } from '../db/schema/org-payments'
import { payouts } from '../db/schema/financials'
import { profiles } from '../db/schema/profiles'
import { quoteItems, quotes } from '../db/schema/quotes'
import { reviews } from '../db/schema/reviews'
import { organisations } from '../db/schema/teams'
import { AppError } from '../utils/errors'
import type { ResolvedOrg } from './internal-org.service'
import { InternalAuditService } from './internal-audit.service'
import { sendTransactionalSms } from './sms.service'
import { GSTService } from './gst.service'

/**
 * Internal Facade reads/writes for the Business Panel (ADR-0036 phases 2–3).
 * Every query is org-scoped: `org_id = :orgId`, or (legacy rows) `org_id IS NULL AND tradie_id = owner`.
 * Money is integer cents. Never log phone numbers, emails, SMS bodies or review text.
 */

const DAY_MS = 24 * 60 * 60 * 1000
const QUOTE_NUDGE_AFTER_DAYS = 3
const QUOTE_NUDGE_BATCH = 20
const REPORT_ROW_CAP = 20_000

const num = (v: unknown): number => {
  const n = Number(v ?? 0)
  return Number.isFinite(n) ? n : 0
}

type OwnedTable = { orgId: AnyPgColumn }

/** Only rows explicitly assigned to the active organisation are visible in the Panel. */
export function ownedBy(table: OwnedTable, org: ResolvedOrg): SQL {
  return eq(table.orgId, org.orgId)
}

const tzText = (tz: string) => sql`${tz}::text`

/** Start of the current day / month in the org timezone, as timestamptz. */
const startOfUnitTz = (unit: 'day' | 'month', tz: string) =>
  sql`(date_trunc(${sql.raw(`'${unit}'`)}, now() at time zone ${tzText(tz)}) at time zone ${tzText(tz)})`

/** YYYY-MM-DD for a Date in a timezone. */
export function dayInTimezone(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

// —— pure helpers (unit-tested without a DB) ——

export function paginate<T extends { id: string }>(rows: T[], limit: number): { items: T[]; nextCursor: string | null } {
  const items = rows.slice(0, limit)
  const nextCursor = rows.length > limit ? items[items.length - 1]?.id ?? null : null
  return { items, nextCursor }
}

/** Window length used only when the caller passes an explicit `from` day. */
export const REPORT_PERIOD_DAYS: Record<ReportPeriod, number> = {
  week: 7,
  month: 30,
  quarter: 90,
  year: 365,
}

const utcDay = (day: string) => Date.parse(`${day}T00:00:00Z`)
const ymd = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10)

/** First day of the calendar period containing `today` (YYYY-MM-DD). Year is the Australian financial year from 1 July. */
export function periodStartDay(period: ReportPeriod, today: string): string {
  const [y, m, d] = today.split('-').map(Number) as [number, number, number]
  switch (period) {
    case 'week': {
      const weekday = new Date(utcDay(today)).getUTCDay() // 0 Sunday … 6 Saturday
      return ymd(y, m, d - ((weekday + 6) % 7))
    }
    case 'month': return ymd(y, m, 1)
    case 'quarter': return ymd(y, m - ((m - 1) % 3), 1)
    case 'year': return m >= 7 ? ymd(y, 7, 1) : ymd(y - 1, 7, 1)
  }
}

/**
 * Report window (ADR-0042 D4): the calendar period to date in the org timezone, today included.
 * An explicit `from` keeps the earlier fixed-length window.
 */
export function resolveReportWindow(
  period: ReportPeriod,
  from: string | undefined,
  now: Date,
  timezone: string,
): { fromDay: string; days: number } {
  if (from) return { fromDay: from, days: REPORT_PERIOD_DAYS[period] }
  const today = dayInTimezone(now, timezone)
  const fromDay = periodStartDay(period, today)
  return { fromDay, days: Math.round((utcDay(today) - utcDay(fromDay)) / DAY_MS) + 1 }
}

/** Last day of a window of `days` days starting on `fromDay` (today, for a period to date). */
export function windowLastDay(fromDay: string, days: number): string {
  return new Date(utcDay(fromDay) + (days - 1) * DAY_MS).toISOString().slice(0, 10)
}

/**
 * The comparison window for a period to date (ADR-0042 B4): the previous calendar period cut to
 * the same number of elapsed days, and never past its own end (31 March compares with the whole of
 * February). An explicit `from` compares with the same number of days just before it.
 */
export function previousWindow(
  period: ReportPeriod,
  current: { fromDay: string; days: number },
  explicitFrom = false,
): { fromDay: string; days: number } {
  const shift = (days: number) => new Date(utcDay(current.fromDay) - days * DAY_MS).toISOString().slice(0, 10)
  if (explicitFrom) return { fromDay: shift(current.days), days: current.days }
  const [y, m] = current.fromDay.split('-').map(Number) as [number, number]
  const fromDay = (() => {
    switch (period) {
      case 'week': return shift(7)
      case 'month': return ymd(y, m - 1, 1)
      case 'quarter': return ymd(y, m - 3, 1)
      case 'year': return ymd(y - 1, m, 1)
    }
  })()
  const length = Math.round((utcDay(current.fromDay) - utcDay(fromDay)) / DAY_MS)
  return { fromDay, days: Math.min(current.days, length) }
}

/** Bucket paid-invoice revenue into 7-day weeks from `rangeStart`. */
export function weeklyBuckets(
  rows: Array<{ paidAt: Date; revenueCents: number }>,
  rangeStart: Date,
  days: number,
): number[] {
  const weeks = Math.ceil(days / 7)
  const buckets = new Array<number>(weeks).fill(0)
  for (const row of rows) {
    const idx = Math.floor((row.paidAt.getTime() - rangeStart.getTime()) / (7 * DAY_MS))
    if (idx >= 0 && idx < weeks) buckets[idx] += row.revenueCents
  }
  return buckets
}

export function deriveQuoteState(status: string, openedCount: number): QuoteListItem['state'] | null {
  switch (status) {
    case 'sent':
      return openedCount > 0 ? 'opened' : 'notOpened'
    case 'accepted':
    case 'declined':
    case 'expired':
      return status
    default:
      return null // drafts are not part of the Panel quote board
  }
}

const LICENCE_DOC_TYPES = ['TRADE_LICENCE', 'PUBLIC_LIABILITY_INSURANCE'] as const
const LIVE_DOC_STATUSES = ['VERIFIED', 'EXPIRING_SOON', 'EXPIRED']

/**
 * Compliance documents that stop a profile being assigned work on `dayEnd`.
 * Mirrors DocumentExpiryService: only live/expired docs count (pending/rejected uploads never grant cover).
 */
export function blockingDocuments(
  docs: Array<{ docType: string; status: string; expiresAt: Date | null }>,
  dayEnd: Date,
): string[] {
  return docs
    .filter((d) => (LICENCE_DOC_TYPES as readonly string[]).includes(d.docType))
    .filter((d) => LIVE_DOC_STATUSES.includes(d.status))
    .filter((d) => d.status === 'EXPIRED' || (d.expiresAt !== null && d.expiresAt.getTime() <= dayEnd.getTime()))
    .map((d) => d.docType)
}

/** A live document ending within this many days makes a person `expiring` (ADR-0042 B1). */
const LICENCE_EXPIRING_DAYS = 60

/**
 * Licence and insurance state of one person today (ADR-0042 B1), by the same rule as assignment.
 * Returns the earliest relevant expiry; never document details.
 */
export function licenceStatus(
  docs: Array<{ docType: string; status: string; expiresAt: Date | null }>,
  now: Date,
): { status: LicenceStatus; expiresAt: string | null } {
  const live = docs
    .filter((d) => (LICENCE_DOC_TYPES as readonly string[]).includes(d.docType))
    .filter((d) => LIVE_DOC_STATUSES.includes(d.status))
  if (live.length === 0) return { status: 'none_on_file', expiresAt: null }

  const earliest = (list: typeof live) => {
    const times = list.flatMap((d) => (d.expiresAt ? [d.expiresAt.getTime()] : []))
    return times.length ? new Date(Math.min(...times)).toISOString() : null
  }
  const blocking = live.filter((d) => d.status === 'EXPIRED' || (d.expiresAt !== null && d.expiresAt.getTime() <= now.getTime()))
  if (blocking.length > 0) return { status: 'blocked', expiresAt: earliest(blocking) }

  const soon = now.getTime() + LICENCE_EXPIRING_DAYS * DAY_MS
  const expiring = live.filter((d) => d.expiresAt !== null && d.expiresAt.getTime() <= soon)
  if (expiring.length > 0) return { status: 'expiring', expiresAt: earliest(expiring) }
  return { status: 'ok', expiresAt: earliest(live) }
}

/** Stored payment method in the Panel's words (ADR-0042 B1). */
export function paymentMethodOf(method: string | null): PaymentMethod | null {
  switch (method) {
    case null: return null
    case 'STRIPE_CARD':
    case 'STRIPE_TAP_TO_PAY': return 'card'
    case 'CASH': return 'cash'
    case 'BANK_TRANSFER': return 'bank_transfer'
    default: return 'other'
  }
}

/** Review counts for 5, 4, 3, 2 and 1 stars, zero-filled. */
export function ratingDistribution(
  rows: Array<{ rating: number; count: number | string }>,
): [number, number, number, number, number] {
  const out: [number, number, number, number, number] = [0, 0, 0, 0, 0]
  for (const r of rows) {
    if (r.rating >= 1 && r.rating <= 5) out[5 - r.rating] += num(r.count)
  }
  return out
}

/** Days between two instants, rounded down, for "sent 6 days ago". */
function wholeDaysSince(then: Date, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - then.getTime()) / DAY_MS))
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || 'there'
}

async function cursorAnchor(
  table: 'customers' | 'invoices' | 'jobs' | 'quotes' | 'reviews',
  org: ResolvedOrg,
  cursor: string | undefined,
): Promise<string | null> {
  if (!cursor) return null
  const source = { customers, invoices, jobs, quotes, reviews }[table]
  const where = table === 'quotes'
    ? and(eq(quotes.id, cursor), eq(quotes.orgId, org.orgId))
    : and(eq(source.id, cursor), ownedBy(source as unknown as OwnedTable, org))
  // Read the anchor as text so it keeps Postgres's microseconds. A JS Date keeps milliseconds
  // only, and rows created later in the same millisecond would be skipped.
  const [row] = await db
    .select({ createdAt: sql<string>`${source.createdAt}::text` })
    .from(source as typeof customers)
    .where(where)
    .limit(1)
  if (!row) throw new AppError('Invalid cursor.', 422, 'INVALID_CURSOR')
  return row.createdAt
}

const keysetBefore = (createdAt: AnyPgColumn, id: AnyPgColumn, anchor: string | null, cursor: string | undefined) =>
  anchor && cursor ? sql`(${createdAt}, ${id}) < (${anchor}::timestamptz, ${cursor}::uuid)` : undefined

/**
 * A customer's unpaid balance and its overdue part, by the payments-summary rules (ADR-0042 B2):
 * owed is sent and overdue invoices; overdue is OVERDUE, or SENT past its due date.
 * The outer table is named in full: drizzle renders a lone column unqualified, which the
 * subquery would bind to `invoices` instead.
 */
const customerOwedSql = sql<string>`(select coalesce(sum(i.total_cents - i.paid_cents), 0)::bigint from invoices i
  where i.org_id = "customers"."org_id" and i.customer_id = "customers"."id" and i.status in ('SENT', 'OVERDUE'))`
const customerOverdueSql = sql<string>`(select coalesce(sum(i.total_cents - i.paid_cents), 0)::bigint from invoices i
  where i.org_id = "customers"."org_id" and i.customer_id = "customers"."id"
    and (i.status = 'OVERDUE' or (i.status = 'SENT' and i.due_at < now())))`

/** Start and end (exclusive) of a window of whole days in the org timezone, as timestamptz. */
function dayWindowSql(fromDay: string, days: number, timezone: string) {
  return {
    start: sql`((${fromDay}::date)::timestamp at time zone ${tzText(timezone)})`,
    end: sql`(((${fromDay}::date + ${days}::int))::timestamp at time zone ${tzText(timezone)})`,
  }
}

export class InternalFacadeService {
  // —— session / panel context ——

  /** Same eligibility as listSessionProfiles (active profile + active org), plus display name. */
  static async panelContext(accountId: string, activeProfileId?: string): Promise<PanelContextResponse> {
    const rows = await db
      .select({
        id: profiles.id,
        orgId: profiles.orgId,
        orgName: organisations.name,
        role: profiles.role,
        displayName: profiles.displayName,
      })
      .from(profiles)
      .innerJoin(organisations, eq(organisations.id, profiles.orgId))
      .where(and(eq(profiles.accountId, accountId), eq(profiles.status, 'active'), eq(organisations.isActive, true)))
      .orderBy(organisations.name, profiles.id)

    const active = activeProfileId ? rows.find((r) => r.id === activeProfileId) : undefined
    return { profiles: rows, orgName: active?.orgName ?? null }
  }

  // —— customers ——

  static async listCustomers(org: ResolvedOrg, query: { cursor?: string; limit: number; owing?: boolean }) {
    const anchor = await cursorAnchor('customers', org, query.cursor)
    const rows = await db
      .select({
        id: customers.id,
        name: customers.name,
        phone: customers.phone,
        suburb: customers.suburb,
        source: customers.source,
        jobsCount: customers.totalJobs,
        spentCents: customers.totalSpentCents,
        lastJobAt: customers.lastJobAt,
        owed: customerOwedSql,
        overdue: customerOverdueSql,
      })
      .from(customers)
      .where(and(
        ownedBy(customers, org),
        query.owing ? sql`${customerOwedSql} > 0` : undefined,
        keysetBefore(customers.createdAt, customers.id, anchor, query.cursor),
      ))
      .orderBy(desc(customers.createdAt), desc(customers.id))
      .limit(query.limit + 1)

    const mapped: CustomerSummary[] = rows.map(({ owed, overdue, ...r }) => ({
      ...r,
      source: r.source,
      lastJobAt: r.lastJobAt?.toISOString() ?? null,
      owedCents: num(owed),
      overdueCents: num(overdue),
    }))
    return paginate(mapped, query.limit)
  }

  static async getCustomer(org: ResolvedOrg, customerId: string): Promise<CustomerDetail> {
    const [r] = await db
      .select({ ...getTableColumns(customers), owed: customerOwedSql, overdue: customerOverdueSql })
      .from(customers)
      .where(and(eq(customers.id, customerId), ownedBy(customers, org)))
      .limit(1)
    if (!r) throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND')
    return {
      id: r.id,
      name: r.name,
      phone: r.phone,
      suburb: r.suburb,
      source: r.source,
      jobsCount: r.totalJobs,
      spentCents: r.totalSpentCents,
      lastJobAt: r.lastJobAt?.toISOString() ?? null,
      email: r.email,
      notes: r.notes,
      address: r.address,
      owedCents: num(r.owed),
      overdueCents: num(r.overdue),
    }
  }

  /**
   * A customer's jobs with their invoice, newest first (ADR-0042 B1). 404 when the customer is
   * not in this org, so another org's customer cannot be probed.
   */
  static async listCustomerJobs(org: ResolvedOrg, customerId: string, query: { cursor?: string; limit: number }) {
    const [owner] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.id, customerId), ownedBy(customers, org)))
      .limit(1)
    if (!owner) throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND')

    const anchor = await cursorAnchor('jobs', org, query.cursor)
    const rows = await db
      .select({
        id: jobs.id,
        title: jobs.title,
        status: jobs.status,
        scheduledAt: jobs.scheduledAt,
        completedAt: jobs.completedAt,
        invoiceNumber: invoices.invoiceNumber,
        invoiceStatus: invoices.status,
        totalCents: invoices.totalCents,
        paidCents: invoices.paidCents,
      })
      .from(jobs)
      .leftJoin(invoices, and(eq(invoices.jobId, jobs.id), eq(invoices.orgId, jobs.orgId)))
      .where(and(
        ownedBy(jobs, org),
        eq(jobs.customerId, customerId),
        keysetBefore(jobs.createdAt, jobs.id, anchor, query.cursor),
      ))
      .orderBy(desc(jobs.createdAt), desc(jobs.id))
      .limit(query.limit + 1)

    const page = paginate(rows, query.limit)
    const items: CustomerJob[] = page.items.map((r) => ({
      jobId: r.id,
      title: r.title,
      status: r.status,
      scheduledAt: r.scheduledAt?.toISOString() ?? null,
      completedAt: r.completedAt?.toISOString() ?? null,
      invoice: r.invoiceNumber && r.invoiceStatus && r.totalCents !== null
        ? {
            number: r.invoiceNumber,
            status: r.invoiceStatus,
            totalCents: r.totalCents,
            // Same "owed" rule as the payments summary: unpaid balance of sent and overdue invoices.
            owedCents: r.invoiceStatus === 'SENT' || r.invoiceStatus === 'OVERDUE' ? Math.max(0, r.totalCents - (r.paidCents ?? 0)) : 0,
          }
        : null,
    }))
    return { items, nextCursor: page.nextCursor }
  }

  static async updateCustomerNotes(org: ResolvedOrg, customerId: string, notes: string) {
    const updated = await db
      .update(customers)
      .set({ notes: notes.length ? notes : null, updatedAt: new Date() })
      .where(and(eq(customers.id, customerId), ownedBy(customers, org)))
      .returning({ id: customers.id })
    if (updated.length === 0) throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND')
    return { ok: true as const }
  }

  // —— payments ——

  static async paymentsSummary(org: ResolvedOrg): Promise<PaymentsSummary> {
    const monthStart = startOfUnitTz('month', org.timezone)
    const [agg] = await db
      .select({
        owed: sql<string>`coalesce(sum(case when ${invoices.status} in ('SENT','OVERDUE') then ${invoices.totalCents} - ${invoices.paidCents} else 0 end), 0)::bigint`,
        overdue: sql<string>`coalesce(sum(case when ${invoices.status} = 'OVERDUE' or (${invoices.status} = 'SENT' and ${invoices.dueAt} < now()) then ${invoices.totalCents} - ${invoices.paidCents} else 0 end), 0)::bigint`,
        paidMonth: sql<string>`coalesce(sum(case when ${invoices.status} = 'PAID' and ${invoices.paidAt} >= ${monthStart} then ${invoices.totalCents} else 0 end), 0)::bigint`,
        gstMonth: sql<string>`coalesce(sum(case when ${invoices.status} = 'PAID' and ${invoices.paidAt} >= ${monthStart} then ${invoices.gstCents} else 0 end), 0)::bigint`,
        invoiceCount: sql<string>`count(*)::bigint`,
        owedCount: sql<string>`(count(*) filter (where ${invoices.status} in ('SENT','OVERDUE')))::bigint`,
        overdueCount: sql<string>`(count(*) filter (where ${invoices.status} = 'OVERDUE' or (${invoices.status} = 'SENT' and ${invoices.dueAt} < now())))::bigint`,
      })
      .from(invoices)
      .where(ownedBy(invoices, org))

    const [payout] = await db
      .select({ amountCents: payouts.amountCents, expectedArrivalAt: payouts.expectedArrivalAt })
      .from(payouts)
      .where(and(ownedBy(payouts, org), inArray(payouts.status, ['pending', 'processing'])))
      .orderBy(asc(payouts.expectedArrivalAt))
      .limit(1)

    return {
      owedCents: num(agg?.owed),
      overdueCents: num(agg?.overdue),
      paidThisMonthCents: num(agg?.paidMonth),
      gstCents: num(agg?.gstMonth),
      nextPayoutCents: payout?.amountCents ?? null,
      nextPayoutAt: payout?.expectedArrivalAt?.toISOString() ?? null,
      invoiceCount: num(agg?.invoiceCount),
      owedCount: num(agg?.owedCount),
      overdueCount: num(agg?.overdueCount),
    }
  }

  static async listInvoices(
    org: ResolvedOrg,
    query: { status?: 'DRAFT' | 'SENT' | 'PAID' | 'OVERDUE' | 'VOID'; cursor?: string; limit: number },
  ) {
    const anchor = await cursorAnchor('invoices', org, query.cursor)
    const rows = await db
      .select({
        id: invoices.id,
        number: invoices.invoiceNumber,
        status: invoices.status,
        totalCents: invoices.totalCents,
        gstCents: invoices.gstCents,
        customerName: customers.name,
        dueAt: invoices.dueAt,
        paidAt: invoices.paidAt,
        profileId: profiles.id,
        profileName: profiles.displayName,
      })
      .from(invoices)
      .leftJoin(customers, eq(customers.id, invoices.customerId))
      .leftJoin(jobs, and(eq(jobs.id, invoices.jobId), eq(jobs.orgId, invoices.orgId)))
      .leftJoin(profiles, and(eq(profiles.id, jobs.assignedProfileId), eq(profiles.orgId, org.orgId)))
      .where(and(
        ownedBy(invoices, org),
        query.status ? eq(invoices.status, query.status) : undefined,
        keysetBefore(invoices.createdAt, invoices.id, anchor, query.cursor),
      ))
      .orderBy(desc(invoices.createdAt), desc(invoices.id))
      .limit(query.limit + 1)

    const mapped: InvoiceListItem[] = rows.map((r) => ({
      ...r,
      dueAt: r.dueAt?.toISOString() ?? null,
      paidAt: r.paidAt?.toISOString() ?? null,
    }))
    return paginate(mapped, query.limit)
  }

  static async remindInvoice(org: ResolvedOrg, invoiceId: string) {
    const [row] = await db
      .select({
        id: invoices.id,
        number: invoices.invoiceNumber,
        status: invoices.status,
        totalCents: invoices.totalCents,
        paidCents: invoices.paidCents,
        dueAt: invoices.dueAt,
        customerName: customers.name,
        customerPhone: customers.phone,
      })
      .from(invoices)
      .leftJoin(customers, eq(customers.id, invoices.customerId))
      .where(and(eq(invoices.id, invoiceId), ownedBy(invoices, org)))
      .limit(1)
    if (!row) throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
    if (row.status !== 'SENT' && row.status !== 'OVERDUE') {
      throw new AppError('Only sent or overdue invoices can be reminded.', 409, 'INVOICE_NOT_REMINDABLE')
    }
    if (!row.customerPhone) {
      throw new AppError('This invoice has no customer phone number.', 409, 'CUSTOMER_PHONE_MISSING')
    }

    const owing = GSTService.toAUD(Math.max(0, row.totalCents - row.paidCents))
    const body = `Hi ${firstName(row.customerName ?? '')}, a friendly reminder that invoice ${row.number} from ${org.name} (${owing}) is awaiting payment. Thanks!`
    const sent = await sendTransactionalSms({
      orgId: org.orgId,
      to: row.customerPhone,
      body,
      purpose: 'payment_reminder',
      timezone: org.timezone,
    })
    return { messageId: sent.messageId, invoiceNumber: row.number }
  }

  // —— reports ——

  static async reports(org: ResolvedOrg, query: { period: ReportPeriod; from?: string }): Promise<ReportsSummary> {
    const now = new Date()
    const { fromDay, days } = resolveReportWindow(query.period, query.from, now, org.timezone)
    const { start: rangeStartSql, end: rangeEndSql } = dayWindowSql(fromDay, days, org.timezone)

    const startRows = await db.execute(sql`select ${rangeStartSql} as t`)
    const rangeStart = new Date((startRows as unknown as Array<{ t: Date | string }>)[0]!.t)

    const paidRows = await db
      .select({
        paidAt: invoices.paidAt,
        subtotalCents: invoices.subtotalCents,
        gstCents: invoices.gstCents,
        totalCents: invoices.totalCents,
      })
      .from(invoices)
      .where(and(
        ownedBy(invoices, org),
        eq(invoices.status, 'PAID'),
        gte(invoices.paidAt, rangeStartSql as unknown as SQL),
        lt(invoices.paidAt, rangeEndSql as unknown as SQL),
      ))
      .limit(REPORT_ROW_CAP)

    let gstCollected = 0
    let salesInclGstCents = 0
    const dated: Array<{ paidAt: Date; revenueCents: number }> = []
    const datedInclGst: Array<{ paidAt: Date; revenueCents: number }> = []
    for (const r of paidRows) {
      gstCollected += r.gstCents
      salesInclGstCents += r.totalCents
      if (r.paidAt) {
        dated.push({ paidAt: r.paidAt, revenueCents: r.subtotalCents })
        datedInclGst.push({ paidAt: r.paidAt, revenueCents: r.totalCents })
      }
    }

    const current = await this.periodHeadline(org, fromDay, days)
    const byProfile = await this.revenueByProfile(org, rangeStartSql, rangeEndSql)
    const prevWindow = previousWindow(query.period, { fromDay, days }, Boolean(query.from))
    const prev = await this.periodHeadline(org, prevWindow.fromDay, prevWindow.days)

    const [expAgg] = await db
      .select({ gst: sql<string>`coalesce(sum(${expenses.gstCents}), 0)::bigint` })
      .from(expenses)
      .where(and(
        eq(expenses.orgId, org.orgId),
        sql`${expenses.spentOn} >= ${fromDay}::date`,
        sql`${expenses.spentOn} < (${fromDay}::date + ${days}::int)`,
      ))

    const bas = await this.basQuarter(org, now)
    const [anyExpense] = await db.select({ id: expenses.id }).from(expenses).where(eq(expenses.orgId, org.orgId)).limit(1)

    return {
      period: query.period,
      from: fromDay,
      to: windowLastDay(fromDay, days),
      salesInclGstCents,
      weeklySalesInclGstCents: weeklyBuckets(datedInclGst, rangeStart, days),
      bas,
      revenueCents: current.revenueCents,
      jobsCount: current.jobsCount,
      averageJobCents: current.averageJobCents,
      repeatRate: current.repeatRate,
      byProfile,
      previous: prev.paidCount === 0 && prev.jobsCount === 0
        ? null
        : {
            from: prevWindow.fromDay,
            to: windowLastDay(prevWindow.fromDay, prevWindow.days),
            revenueCents: prev.revenueCents,
            jobsCount: prev.jobsCount,
            averageJobCents: prev.averageJobCents,
            repeatRate: prev.repeatRate,
          },
      weeklyRevenueCents: weeklyBuckets(dated, rangeStart, days),
      basGstCollectedCents: gstCollected,
      basGstOnExpensesCents: num(expAgg?.gst),
      exclusions: [
        'Revenue is shown ex GST and counts paid invoices only',
        'Draft, unpaid and void invoices are excluded',
        'Expenses without a recorded GST amount add no credit',
        'GST is counted on a cash basis, from paid invoices',
        ...(anyExpense ? [] : ['No expenses are recorded, so GST on expenses is zero']),
      ],
    }
  }

  /**
   * Revenue by the person assigned to each paid invoice's job, on the same basis as `revenueCents`
   * (ex GST, paid in the window), largest first; null person last (ADR-0042 B5). Bounded by the
   * number of profiles.
   */
  private static async revenueByProfile(org: ResolvedOrg, start: SQL, end: SQL) {
    const revenue = sql<string>`coalesce(sum(${invoices.subtotalCents}), 0)::bigint`
    const rows = await db
      .select({ profileId: profiles.id, name: profiles.displayName, revenue })
      .from(invoices)
      .leftJoin(jobs, and(eq(jobs.id, invoices.jobId), eq(jobs.orgId, invoices.orgId)))
      .leftJoin(profiles, and(eq(profiles.id, jobs.assignedProfileId), eq(profiles.orgId, org.orgId)))
      .where(and(
        ownedBy(invoices, org),
        eq(invoices.status, 'PAID'),
        gte(invoices.paidAt, start),
        lt(invoices.paidAt, end),
      ))
      .groupBy(profiles.id, profiles.displayName)
      .orderBy(sql`${revenue} desc`, sql`${profiles.id} is null`, asc(profiles.displayName), asc(profiles.id))
    return rows.map((r) => ({ profileId: r.profileId ?? null, name: r.name ?? null, revenueCents: num(r.revenue) }))
  }

  /**
   * Headline report metrics for a window of whole days in the org timezone (ADR-0042 B4): revenue
   * ex GST from paid invoices, completed jobs, average job and repeat rate. `paidCount` lets the
   * caller tell "no data" from zero.
   */
  private static async periodHeadline(org: ResolvedOrg, fromDay: string, days: number) {
    const { start, end } = dayWindowSql(fromDay, days, org.timezone)
    const [paid] = await db
      .select({
        revenue: sql<string>`coalesce(sum(${invoices.subtotalCents}), 0)::bigint`,
        count: sql<string>`count(*)::bigint`,
        customers: sql<string>`count(distinct ${customers.id})::bigint`,
        repeat: sql<string>`(count(distinct ${customers.id}) filter (where ${customers.totalJobs} > 1))::bigint`,
      })
      .from(invoices)
      .leftJoin(customers, eq(customers.id, invoices.customerId))
      .where(and(
        ownedBy(invoices, org),
        eq(invoices.status, 'PAID'),
        gte(invoices.paidAt, start as unknown as SQL),
        lt(invoices.paidAt, end as unknown as SQL),
      ))
    const [jobAgg] = await db
      .select({ count: sql<string>`count(*)::bigint` })
      .from(jobs)
      .where(and(
        ownedBy(jobs, org),
        inArray(jobs.status, ['COMPLETED', 'INVOICED']),
        gte(jobs.completedAt, start as unknown as SQL),
        lt(jobs.completedAt, end as unknown as SQL),
      ))
    const revenueCents = num(paid?.revenue)
    const jobsCount = num(jobAgg?.count)
    const customerTotal = num(paid?.customers)
    return {
      revenueCents,
      paidCount: num(paid?.count),
      jobsCount,
      averageJobCents: jobsCount > 0 ? Math.round(revenueCents / jobsCount) : 0,
      repeatRate: customerTotal > 0 ? Math.round((num(paid?.repeat) / customerTotal) * 1000) / 1000 : null,
    }
  }

  /**
   * The current BAS quarter to date in the org timezone, whatever report period is selected
   * (ADR-0042 B2, decision 3). Cash basis. `null` when the business is not GST registered.
   */
  private static async basQuarter(org: ResolvedOrg, now: Date): Promise<NonNullable<ReportsSummary['bas']> | null> {
    const [registration] = await db
      .select({ gstRegistered: organisations.gstRegistered })
      .from(organisations)
      .where(eq(organisations.id, org.orgId))
      .limit(1)
    if (registration?.gstRegistered !== true) return null

    const { fromDay, days } = resolveReportWindow('quarter', undefined, now, org.timezone)
    const { start, end } = dayWindowSql(fromDay, days, org.timezone)
    const [paid] = await db
      .select({
        total: sql<string>`coalesce(sum(${invoices.totalCents}), 0)::bigint`,
        gst: sql<string>`coalesce(sum(${invoices.gstCents}), 0)::bigint`,
      })
      .from(invoices)
      .where(and(
        ownedBy(invoices, org),
        eq(invoices.status, 'PAID'),
        gte(invoices.paidAt, start as unknown as SQL),
        lt(invoices.paidAt, end as unknown as SQL),
      ))
    const [spent] = await db
      .select({ gst: sql<string>`coalesce(sum(${expenses.gstCents}), 0)::bigint` })
      .from(expenses)
      .where(and(
        eq(expenses.orgId, org.orgId),
        sql`${expenses.spentOn} >= ${fromDay}::date`,
        sql`${expenses.spentOn} < (${fromDay}::date + ${days}::int)`,
      ))
    const gstCollectedCents = num(paid?.gst)
    const gstOnExpensesCents = num(spent?.gst)
    return {
      from: fromDay,
      to: windowLastDay(fromDay, days),
      salesInclGstCents: num(paid?.total),
      gstCollectedCents,
      gstOnExpensesCents,
      basGstToPayCents: gstCollectedCents - gstOnExpensesCents,
    }
  }

  // —— overview ——

  static async overview(org: ResolvedOrg): Promise<Overview> {
    const money = await this.paymentsSummary(org)
    const dayStart = startOfUnitTz('day', org.timezone)
    const dayEnd = sql`((date_trunc('day', now() at time zone ${tzText(org.timezone)}) + interval '1 day') at time zone ${tzText(org.timezone)})`
    const monthStart = startOfUnitTz('month', org.timezone)

    const todayRows = await db
      .select({
        jobId: jobs.id,
        title: jobs.title,
        suburb: jobs.suburb,
        scheduledAt: jobs.scheduledAt,
        status: jobs.status,
        profileId: profiles.id,
        profileName: profiles.displayName,
      })
      .from(jobs)
      .leftJoin(profiles, and(eq(profiles.id, jobs.assignedProfileId), eq(profiles.orgId, org.orgId)))
      .where(and(
        ownedBy(jobs, org),
        ne(jobs.status, 'CANCELLED'),
        gte(jobs.scheduledAt, dayStart as unknown as SQL),
        lt(jobs.scheduledAt, dayEnd as unknown as SQL),
      ))
      .orderBy(asc(jobs.scheduledAt))
      .limit(50)

    const overdueRows = await db
      .select({
        id: invoices.id,
        number: invoices.invoiceNumber,
        customerName: customers.name,
        owingCents: sql<number>`greatest(${invoices.totalCents} - ${invoices.paidCents}, 0)::int`,
      })
      .from(invoices)
      .leftJoin(customers, and(eq(customers.id, invoices.customerId), eq(customers.orgId, invoices.orgId)))
      .where(and(
        ownedBy(invoices, org),
        or(eq(invoices.status, 'OVERDUE'), and(eq(invoices.status, 'SENT'), lt(invoices.dueAt, sql`now()`))),
      ))
      .orderBy(asc(invoices.dueAt))
      .limit(5)

    const reviewRows = await db
      .select({ id: reviews.id, customerName: customers.name })
      .from(reviews)
      .leftJoin(jobs, and(eq(jobs.id, reviews.jobId), eq(jobs.orgId, reviews.orgId)))
      .leftJoin(customers, and(
        eq(customers.id, sql`coalesce(${reviews.customerId}, ${jobs.customerId})`),
        eq(customers.orgId, reviews.orgId),
      ))
      .where(and(ownedBy(reviews, org), isNull(reviews.replyBody)))
      .orderBy(desc(reviews.createdAt))
      .limit(5)

    const now = new Date()
    const staleBefore = new Date(now.getTime() - QUOTE_NUDGE_AFTER_DAYS * DAY_MS)
    const staleQuotes = await db
      .select({ id: quotes.id, createdAt: quotes.createdAt, sentAt: this.sentAtSql, customerName: customers.name })
      .from(quotes)
      .leftJoin(customers, and(eq(customers.orgId, quotes.orgId), eq(customers.id, quotes.customerId)))
      .where(and(eq(quotes.orgId, org.orgId), eq(quotes.status, 'sent'), lt(quotes.createdAt, staleBefore)))
      .orderBy(asc(quotes.createdAt))
      .limit(5)

    const recent = await db
      .select({
        invoiceId: invoices.id,
        amountCents: invoices.totalCents,
        paidAt: invoices.paidAt,
        customerName: customers.name,
        invoiceNumber: invoices.invoiceNumber,
        paymentMethod: invoices.paymentMethod,
      })
      .from(invoices)
      .leftJoin(customers, eq(customers.id, invoices.customerId))
      .where(and(ownedBy(invoices, org), eq(invoices.status, 'PAID'), sql`${invoices.paidAt} is not null`))
      .orderBy(desc(invoices.paidAt))
      .limit(5)

    // Keep-for-BAS: GST collected this month less GST paid on this month's expenses (never negative).
    const [expAgg] = await db
      .select({ gst: sql<string>`coalesce(sum(${expenses.gstCents}), 0)::bigint` })
      .from(expenses)
      .where(and(eq(expenses.orgId, org.orgId), sql`${expenses.spentOn} >= (${monthStart})::date`))
    const keepForBasCents = Math.max(0, money.gstCents - num(expAgg?.gst))

    // Forecast, money in only (decision 5): unpaid balance of invoices due within 30 days, overdue included.
    const [expected] = await db
      .select({
        cents: sql<string>`coalesce(sum(${invoices.totalCents} - ${invoices.paidCents}), 0)::bigint`,
        count: sql<string>`count(*)::bigint`,
      })
      .from(invoices)
      .where(and(
        ownedBy(invoices, org),
        inArray(invoices.status, ['SENT', 'OVERDUE']),
        or(eq(invoices.status, 'OVERDUE'), lt(invoices.dueAt, sql`now() + interval '30 days'`)),
      ))

    // Last month cut to the same day of the month (ADR-0042 B4); null when nothing was paid then.
    const lastMonth = previousWindow('month', resolveReportWindow('month', undefined, new Date(), org.timezone))
    const lastMonthSql = dayWindowSql(lastMonth.fromDay, lastMonth.days, org.timezone)
    const [paidLastMonth] = await db
      .select({
        cents: sql<string>`coalesce(sum(${invoices.totalCents}), 0)::bigint`,
        count: sql<string>`count(*)::bigint`,
      })
      .from(invoices)
      .where(and(
        ownedBy(invoices, org),
        eq(invoices.status, 'PAID'),
        gte(invoices.paidAt, lastMonthSql.start as unknown as SQL),
        lt(invoices.paidAt, lastMonthSql.end as unknown as SQL),
      ))

    return {
      money: {
        ...money,
        keepForBasCents,
        paidPreviousMonthToDateCents: num(paidLastMonth?.count) > 0 ? num(paidLastMonth?.cents) : null,
        expectedNext30Cents: num(expected?.cents),
        expectedNext30Count: num(expected?.count),
        afterBasCents: money.paidThisMonthCents - keepForBasCents,
      },
      today: todayRows.map((r) => ({
        jobId: r.jobId,
        title: r.title,
        suburb: r.suburb,
        scheduledAt: r.scheduledAt?.toISOString() ?? null,
        status: r.status,
        profileId: r.profileId ?? null,
        profileName: r.profileName ?? null,
      })),
      // `detail` is the task's second line (ADR-0042 B1). Business drops invoice tasks for managers.
      needsAttention: [
        ...overdueRows.map((r) => {
          const owing = GSTService.toAUD(num(r.owingCents))
          return {
            kind: 'invoice_overdue' as const, id: r.id, label: `Invoice ${r.number} is overdue`,
            detail: r.customerName ? `${r.customerName} owes ${owing}` : `${owing} owing`,
          }
        }),
        ...reviewRows.map((r) => ({
          kind: 'review_reply' as const, id: r.id, label: 'A review needs a reply',
          detail: r.customerName ? `From ${r.customerName}` : null,
        })),
        ...staleQuotes.map((r) => {
          const age = wholeDaysSince(r.sentAt ? new Date(r.sentAt) : r.createdAt, now)
          const ago = `${age} ${age === 1 ? 'day' : 'days'} ago`
          return {
            kind: 'quote_stale' as const, id: r.id, label: 'A quote has had no answer',
            detail: r.customerName ? `${r.customerName}, sent ${ago}` : `Sent ${ago}`,
          }
        }),
      ],
      recentPayments: recent.flatMap((r) =>
        r.paidAt
          ? [{
              invoiceId: r.invoiceId, amountCents: r.amountCents, paidAt: r.paidAt.toISOString(), customerName: r.customerName,
              invoiceNumber: r.invoiceNumber, method: paymentMethodOf(r.paymentMethod),
            }]
          : [],
      ),
    }
  }

  // —— schedule ——

  static async schedule(org: ResolvedOrg, query: { from: string; to: string }): Promise<ScheduleResponse> {
    const fromMs = Date.parse(`${query.from}T00:00:00Z`)
    const toMs = Date.parse(`${query.to}T00:00:00Z`)
    if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs < fromMs) {
      throw new AppError('Invalid schedule range.', 422, 'VALIDATION')
    }
    const spanDays = Math.round((toMs - fromMs) / DAY_MS) + 1
    if (spanDays > 42) throw new AppError('Schedule range is limited to 42 days.', 422, 'VALIDATION')

    const tz = tzText(org.timezone)
    const startSql = sql`((${query.from}::date)::timestamp at time zone ${tz})`
    const endSql = sql`(((${query.to}::date + 1))::timestamp at time zone ${tz})`

    const rows = await db
      .select({
        jobId: jobs.id,
        title: jobs.title,
        suburb: jobs.suburb,
        status: jobs.status,
        scheduledAt: jobs.scheduledAt,
        profileId: jobs.assignedProfileId,
        customerId: jobs.customerId,
        customerName: customers.name,
        customerPhone: customers.phone,
        notes: jobs.notes,
      })
      .from(jobs)
      .leftJoin(customers, and(eq(customers.id, jobs.customerId), eq(customers.orgId, jobs.orgId)))
      .where(and(
        ownedBy(jobs, org),
        ne(jobs.status, 'CANCELLED'),
        gte(jobs.scheduledAt, startSql as unknown as SQL),
        lt(jobs.scheduledAt, endSql as unknown as SQL),
      ))
      .orderBy(asc(jobs.scheduledAt))
      .limit(1000)

    const profileIds = [...new Set(rows.flatMap((r) => (r.profileId ? [r.profileId] : [])))]
    const names = new Map<string, string>()
    if (profileIds.length) {
      const people = await db
        .select({ id: profiles.id, name: profiles.displayName })
        .from(profiles)
        .where(and(eq(profiles.orgId, org.orgId), inArray(profiles.id, profileIds)))
      for (const p of people) names.set(p.id, p.name)
    }

    // Every active profile with a licence state, so people with no jobs can be assigned (ADR-0042 B1).
    const activePeople = await db
      .select({ id: profiles.id, name: profiles.displayName, role: profiles.role, accountId: profiles.accountId })
      .from(profiles)
      .where(and(eq(profiles.orgId, org.orgId), eq(profiles.status, 'active')))
      .orderBy(asc(profiles.displayName), asc(profiles.id))
    const docsByAccount = new Map<string, Array<{ docType: string; status: string; expiresAt: Date | null }>>()
    if (activePeople.length) {
      const docs = await db
        .select({ accountId: tradeDocuments.tradieId, docType: tradeDocuments.docType, status: tradeDocuments.status, expiresAt: tradeDocuments.expiresAt })
        .from(tradeDocuments)
        .where(inArray(tradeDocuments.tradieId, [...new Set(activePeople.map((p) => p.accountId))]))
      for (const d of docs) docsByAccount.set(d.accountId, [...(docsByAccount.get(d.accountId) ?? []), d])
    }
    const now = new Date()
    const peopleOut: NonNullable<ScheduleResponse['people']> = activePeople.map((p) => {
      const licence = licenceStatus(docsByAccount.get(p.accountId) ?? [], now)
      return { profileId: p.id, name: p.name, role: p.role, licenceStatus: licence.status, licenceExpiresAt: licence.expiresAt }
    })

    const dayList: string[] = []
    for (let i = 0; i < spanDays; i++) dayList.push(new Date(fromMs + i * DAY_MS).toISOString().slice(0, 10))
    const byDay = new Map<string, Map<string, ScheduleResponse['days'][number]['people'][number]>>(
      dayList.map((d) => [d, new Map()]),
    )
    const unassigned: ScheduleResponse['unassigned'] = []

    for (const r of rows) {
      const job = {
        jobId: r.jobId,
        title: r.title,
        suburb: r.suburb,
        status: r.status,
        scheduledAt: r.scheduledAt?.toISOString() ?? null,
        customerId: r.customerId,
        customerName: r.customerName,
        customerPhone: r.customerPhone,
        notes: r.notes,
      }
      const name = r.profileId ? names.get(r.profileId) : undefined
      if (!r.profileId || !name) {
        unassigned.push(job)
        continue
      }
      const day = r.scheduledAt ? dayInTimezone(r.scheduledAt, org.timezone) : null
      const people = day ? byDay.get(day) : undefined
      if (!people) continue
      const person = people.get(r.profileId) ?? { profileId: r.profileId, name, jobs: [] }
      person.jobs.push(job)
      people.set(r.profileId, person)
    }

    return {
      from: query.from,
      to: query.to,
      days: dayList.map((day) => ({ day, people: [...(byDay.get(day)?.values() ?? [])] })),
      unassigned,
      people: peopleOut,
    }
  }

  static async assignJob(org: ResolvedOrg, jobId: string, body: AssignJobBody) {
    const [job] = await db
      .select({ id: jobs.id, status: jobs.status })
      .from(jobs)
      .where(and(eq(jobs.id, jobId), ownedBy(jobs, org)))
      .limit(1)
    if (!job) throw new AppError('Job not found.', 404, 'JOB_NOT_FOUND')
    if (['CANCELLED', 'COMPLETED', 'INVOICED'].includes(job.status)) {
      throw new AppError('This job can no longer be assigned.', 409, 'JOB_NOT_ASSIGNABLE')
    }

    const [profile] = await db
      .select({ id: profiles.id, accountId: profiles.accountId, status: profiles.status })
      .from(profiles)
      .where(and(eq(profiles.id, body.profileId), eq(profiles.orgId, org.orgId)))
      .limit(1)
    if (!profile || profile.status !== 'active') {
      throw new AppError('Profile not found.', 404, 'PROFILE_NOT_FOUND')
    }

    const dayEndMs = Date.parse(`${body.day}T00:00:00Z`)
    if (!Number.isFinite(dayEndMs)) throw new AppError('Invalid day.', 422, 'VALIDATION')
    // Documents must cover the whole assigned day (end of day, UTC-conservative by +1 day).
    const dayEnd = new Date(dayEndMs + 2 * DAY_MS)
    const docs = await db
      .select({ docType: tradeDocuments.docType, status: tradeDocuments.status, expiresAt: tradeDocuments.expiresAt })
      .from(tradeDocuments)
      .where(eq(tradeDocuments.tradieId, profile.accountId))
    const blocked = [...new Set(blockingDocuments(docs, dayEnd))]
    if (blocked.length > 0) {
      throw new AppError('This person has an expired licence or insurance document.', 409, 'DOCS_EXPIRED', {
        code: 'DOCS_EXPIRED',
        docTypes: blocked,
      })
    }

    const tz = tzText(org.timezone)
    await db
      .update(jobs)
      .set({
        assignedProfileId: profile.id,
        // Keep the local time of day; default 9am when the job was unscheduled.
        scheduledAt: sql`((${body.day}::date + coalesce((${jobs.scheduledAt} at time zone ${tz})::time, time '09:00'))::timestamp at time zone ${tz})`,
        updatedAt: new Date(),
      })
      .where(and(eq(jobs.id, jobId), ownedBy(jobs, org)))
    return { ok: true as const }
  }

  // —— quotes ——

  private static openedCountSql = sql<number>`(select count(*)::int from quote_events qe where qe.org_id = "quotes"."org_id" and qe.quote_id = "quotes"."id" and qe.kind = 'opened')`
  private static lastOpenedSql = sql<Date | null>`(select max(qe.at) from quote_events qe where qe.org_id = "quotes"."org_id" and qe.quote_id = "quotes"."id" and qe.kind = 'opened')`
  private static sentAtSql = sql<Date | null>`(select min(qe.at) from quote_events qe where qe.org_id = "quotes"."org_id" and qe.quote_id = "quotes"."id" and qe.kind = 'sent')`

  /**
   * Quote metrics for a window of whole days (ADR-0042 B4). A quote counts on its decision date:
   * the first accepted, declined or expired event, else when it was last updated. Reply time runs
   * from the first sent event (else creation) to the first accepted or declined event in the window.
   */
  private static decidedQuotesSql(org: ResolvedOrg, start: SQL, end: SQL) {
    return sql`(
      select q.id, q.status, q.total_cents, q.customer_id, q.job_id, coalesce(d.at, q.updated_at) as decided_at
      from quotes q
      left join lateral (
        select min(e.at) as at from quote_events e
        where e.org_id = q.org_id and e.quote_id = q.id and e.kind in ('accepted', 'declined', 'expired')
      ) d on true
      where q.org_id = ${org.orgId}
        and q.status in ('accepted', 'declined', 'expired')
        and coalesce(d.at, q.updated_at) >= ${start}
        and coalesce(d.at, q.updated_at) < ${end}
    )`
  }

  private static async quoteWindowMetrics(org: ResolvedOrg, fromDay: string, days: number) {
    const { start, end } = dayWindowSql(fromDay, days, org.timezone)
    const decidedRows = await db.execute(sql`
      select count(*)::int as decided,
        (count(*) filter (where dq.status = 'accepted'))::int as accepted,
        coalesce(sum(dq.total_cents) filter (where dq.status = 'accepted'), 0)::bigint as won_total,
        avg(dq.total_cents) filter (where dq.status = 'accepted') as won
      from ${this.decidedQuotesSql(org, start, end)} dq
    `)
    const replyRows = await db.execute(sql`
      select avg(extract(epoch from (r.at - coalesce(s.at, q.created_at))) / 3600.0) as hours
      from quotes q
      join lateral (
        select min(e.at) as at from quote_events e
        where e.org_id = q.org_id and e.quote_id = q.id and e.kind in ('accepted', 'declined')
      ) r on r.at is not null
      left join lateral (
        select min(e.at) as at from quote_events e
        where e.org_id = q.org_id and e.quote_id = q.id and e.kind = 'sent'
      ) s on true
      where q.org_id = ${org.orgId} and r.at >= ${start} and r.at < ${end}
    `)
    const d = (decidedRows as unknown as Array<{ decided: number; accepted: number; won_total: string | number; won: string | number | null }>)[0]
    const hours = (replyRows as unknown as Array<{ hours: string | number | null }>)[0]?.hours
    const decided = num(d?.decided)
    return {
      decided,
      acceptedCount: num(d?.accepted),
      acceptedTotalCents: num(d?.won_total),
      winRate: decided > 0 ? Math.round((num(d?.accepted) / decided) * 1000) / 1000 : null,
      averageReplyHours: hours === null || hours === undefined ? null : Math.round(Number(hours) * 10) / 10,
      averageWonCents: d?.won === null || d?.won === undefined ? null : Math.round(Number(d.won)),
    }
  }

  static async quotesSummary(org: ResolvedOrg): Promise<QuotesSummary> {
    const [waiting] = await db
      .select({
        count: sql<string>`count(*)::bigint`,
        cents: sql<string>`coalesce(sum(${quotes.totalCents}), 0)::bigint`,
      })
      .from(quotes)
      .where(and(eq(quotes.orgId, org.orgId), eq(quotes.status, 'sent')))

    const month = resolveReportWindow('month', undefined, new Date(), org.timezone)
    const lastMonth = previousWindow('month', month)
    const current = await this.quoteWindowMetrics(org, month.fromDay, month.days)
    const prev = await this.quoteWindowMetrics(org, lastMonth.fromDay, lastMonth.days)

    // Won this month (ADR-0042 B5): the five largest accepted quotes, by the same decision date.
    const monthSql = dayWindowSql(month.fromDay, month.days, org.timezone)
    const wonRows = await db.execute(sql`
      select dq.id as quote_id, c.name as customer_name, dq.total_cents,
        coalesce(j.title, (
          select qi.description from quote_items qi
          where qi.org_id = ${org.orgId} and qi.quote_id = dq.id
          order by qi.sort_order, qi.created_at, qi.id limit 1)) as job_title
      from ${this.decidedQuotesSql(org, monthSql.start, monthSql.end)} dq
      left join customers c on c.org_id = ${org.orgId} and c.id = dq.customer_id
      left join jobs j on j.org_id = ${org.orgId} and j.id = dq.job_id
      where dq.status = 'accepted'
      order by dq.total_cents desc, dq.decided_at desc, dq.id desc
      limit 5
    `)
    const won = {
      count: current.acceptedCount,
      totalCents: current.acceptedTotalCents,
      items: (wonRows as unknown as Array<{ quote_id: string; customer_name: string | null; job_title: string | null; total_cents: number }>)
        .map((r) => ({ quoteId: r.quote_id, customerName: r.customer_name ?? null, jobTitle: r.job_title ?? null, totalCents: num(r.total_cents) })),
    }

    const nudgeEligibleCount = (await this.nudgeCandidates(org)).length

    return {
      winRate: current.winRate,
      waitingCents: num(waiting?.cents),
      averageReplyHours: current.averageReplyHours,
      exclusions: [
        'Draft quotes are not counted',
        'Win rate, reply time and average won quote cover this month to date, by the day each quote was decided',
        'Win rate counts accepted against accepted, declined and expired quotes',
      ],
      nudgeEligibleCount,
      periodFrom: month.fromDay,
      periodTo: windowLastDay(month.fromDay, month.days),
      waitingCount: num(waiting?.count),
      averageWonCents: current.averageWonCents,
      won,
      previous: prev.decided === 0 && prev.averageReplyHours === null
        ? null
        : { winRate: prev.winRate, averageReplyHours: prev.averageReplyHours, averageWonCents: prev.averageWonCents },
    }
  }

  static async listQuotes(
    org: ResolvedOrg,
    query: { state?: QuoteListItem['state']; cursor?: string; limit: number },
  ) {
    const anchor = await cursorAnchor('quotes', org, query.cursor)
    const stateFilter = (() => {
      switch (query.state) {
        case 'notOpened': return and(eq(quotes.status, 'sent'), sql`${this.openedCountSql} = 0`)
        case 'opened': return and(eq(quotes.status, 'sent'), sql`${this.openedCountSql} > 0`)
        case 'accepted':
        case 'declined':
        case 'expired': return eq(quotes.status, query.state)
        default: return ne(quotes.status, 'draft')
      }
    })()

    const rows = await db
      .select({
        id: quotes.id,
        status: quotes.status,
        customerName: customers.name,
        totalCents: quotes.totalCents,
        openedCount: this.openedCountSql,
        sentAt: this.sentAtSql,
        lastOpenedAt: this.lastOpenedSql,
        createdAt: quotes.createdAt,
        customerId: quotes.customerId,
        // Job title, else the first quote item (ADR-0042 B1).
        jobTitle: sql<string | null>`coalesce(${jobs.title}, (
          select qi.description from ${quoteItems} qi
          where qi.org_id = ${quotes.orgId} and qi.quote_id = ${quotes.id}
          order by qi.sort_order, qi.created_at, qi.id limit 1))`,
        suburb: sql<string | null>`coalesce(${jobs.suburb}, ${customers.suburb})`,
      })
      .from(quotes)
      .leftJoin(customers, and(eq(customers.orgId, quotes.orgId), eq(customers.id, quotes.customerId)))
      .leftJoin(jobs, and(eq(jobs.orgId, quotes.orgId), eq(jobs.id, quotes.jobId)))
      .where(and(eq(quotes.orgId, org.orgId), stateFilter, keysetBefore(quotes.createdAt, quotes.id, anchor, query.cursor)))
      .orderBy(desc(quotes.createdAt), desc(quotes.id))
      .limit(query.limit + 1)

    const mapped: QuoteListItem[] = rows.flatMap((r) => {
      const state = deriveQuoteState(r.status, num(r.openedCount))
      if (!state) return []
      return [{
        id: r.id,
        customerName: r.customerName,
        state,
        totalCents: r.totalCents,
        openedCount: num(r.openedCount),
        sentAt: new Date(r.sentAt ?? r.createdAt).toISOString(),
        lastOpenedAt: r.lastOpenedAt ? new Date(r.lastOpenedAt).toISOString() : null,
        customerId: r.customerId,
        jobTitle: r.jobTitle ?? null,
        suburb: r.suburb ?? null,
      }]
    })
    return paginate(mapped, query.limit)
  }

  /**
   * Quotes a nudge would text now: sent, older than 3 days, still valid, not nudged in the
   * last 3 days, at most 20. Shared by `quotesSummary.nudgeEligibleCount` and `nudgeQuotes` (ADR-0042 D6).
   */
  private static async nudgeCandidates(org: ResolvedOrg) {
    const cutoff = new Date(Date.now() - QUOTE_NUDGE_AFTER_DAYS * DAY_MS)
    const candidates = await db
      .select({
        id: quotes.id,
        customerName: customers.name,
        customerPhone: customers.phone,
      })
      .from(quotes)
      .innerJoin(customers, and(eq(customers.orgId, quotes.orgId), eq(customers.id, quotes.customerId)))
      .where(and(
        eq(quotes.orgId, org.orgId),
        eq(quotes.status, 'sent'),
        lt(quotes.createdAt, cutoff),
        sql`(${quotes.validUntil} is null or ${quotes.validUntil} >= current_date)`,
      ))
      .orderBy(asc(quotes.createdAt))
      .limit(QUOTE_NUDGE_BATCH * 3)

    if (candidates.length === 0) return []

    const recent = await db
      .select({ entityId: auditLog.entityId })
      .from(auditLog)
      .where(and(
        eq(auditLog.orgId, org.orgId),
        eq(auditLog.action, 'quote.nudged'),
        gt(auditLog.at, cutoff),
        inArray(auditLog.entityId, candidates.map((c) => c.id)),
      ))
    const alreadyNudged = new Set(recent.map((r) => r.entityId))
    return candidates.filter((c) => !alreadyNudged.has(c.id)).slice(0, QUOTE_NUDGE_BATCH)
  }

  /**
   * Nudge sent quotes older than 3 days that were not nudged in the last 3 days.
   * Returns how many texts were sent. Quiet hours abort the whole batch (409 from the SMS layer).
   */
  static async nudgeQuotes(org: ResolvedOrg, requestId: string, profileId: string | null) {
    let nudged = 0
    for (const quote of await this.nudgeCandidates(org)) {
      try {
        const sent = await sendTransactionalSms({
          orgId: org.orgId,
          to: quote.customerPhone,
          body: `Hi ${firstName(quote.customerName)}, just checking in on the quote ${org.name} sent you. Reply here if you have any questions.`,
          purpose: 'quote_nudge',
          timezone: org.timezone,
        })
        nudged += 1
        await InternalAuditService.write({
          orgId: org.orgId,
          action: 'quote.nudged',
          entity: 'quote',
          entityId: quote.id,
          requestId,
          profileId,
          changes: { messageId: sent.messageId },
        })
      } catch (err) {
        // Quiet hours apply to everyone: stop. Opt-outs / rate limits only skip this customer.
        if (err instanceof AppError && err.code === 'SMS_QUIET_HOURS') throw err
        if (err instanceof AppError && err.statusCode < 500) continue
        throw err
      }
    }
    return { nudged }
  }

  // —— reviews ——

  static async reviewsSummary(org: ResolvedOrg): Promise<ReviewsSummary> {
    const [agg] = await db
      .select({
        avg: sql<string | null>`avg(${reviews.rating})::float8`,
        count: sql<string>`count(*)::bigint`,
        needsReply: sql<string>`(count(*) filter (where ${reviews.replyBody} is null))::bigint`,
      })
      .from(reviews)
      .where(ownedBy(reviews, org))
    const count = num(agg?.count)

    const byRating = await db
      .select({ rating: reviews.rating, count: sql<string>`count(*)::bigint` })
      .from(reviews)
      .where(ownedBy(reviews, org))
      .groupBy(reviews.rating)

    // Bounded by the number of profiles in the org.
    const byProfile = await db
      .select({ profileId: profiles.id, name: profiles.displayName, count: sql<string>`count(*)::bigint` })
      .from(reviews)
      .innerJoin(jobs, and(eq(jobs.id, reviews.jobId), eq(jobs.orgId, reviews.orgId)))
      .innerJoin(profiles, and(eq(profiles.id, jobs.assignedProfileId), eq(profiles.orgId, reviews.orgId)))
      .where(ownedBy(reviews, org))
      .groupBy(profiles.id, profiles.displayName)
      .orderBy(desc(sql`count(*)`), asc(profiles.displayName))

    return {
      averageRating: count > 0 && agg?.avg !== null && agg?.avg !== undefined ? Math.round(Number(agg.avg) * 10) / 10 : null,
      count,
      needsReplyCount: num(agg?.needsReply),
      distribution: ratingDistribution(byRating),
      byProfile: byProfile.map((p) => ({ profileId: p.profileId, name: p.name, count: num(p.count) })),
    }
  }

  static async listReviews(
    org: ResolvedOrg,
    query: { needsReply?: boolean; profileId?: string; cursor?: string; limit: number },
  ) {
    const anchor = await cursorAnchor('reviews', org, query.cursor)
    const rows = await db
      .select({
        id: reviews.id,
        rating: reviews.rating,
        body: reviews.body,
        customerName: customers.name,
        reply: reviews.replyBody,
        createdAt: reviews.createdAt,
        profileId: jobs.assignedProfileId,
        profileName: profiles.displayName,
        suburb: jobs.suburb,
        jobTitle: jobs.title,
      })
      .from(reviews)
      .leftJoin(jobs, and(eq(jobs.id, reviews.jobId), eq(jobs.orgId, reviews.orgId)))
      .leftJoin(profiles, and(eq(profiles.id, jobs.assignedProfileId), eq(profiles.orgId, reviews.orgId)))
      // Public reviews are stored without customer_id: fall back to the job's customer (ADR-0042 D9).
      .leftJoin(customers, and(
        eq(customers.id, sql`coalesce(${reviews.customerId}, ${jobs.customerId})`),
        eq(customers.orgId, reviews.orgId),
      ))
      .where(and(
        ownedBy(reviews, org),
        query.needsReply === true ? isNull(reviews.replyBody) : undefined,
        query.needsReply === false ? sql`${reviews.replyBody} is not null` : undefined,
        query.profileId ? eq(jobs.assignedProfileId, query.profileId) : undefined,
        keysetBefore(reviews.createdAt, reviews.id, anchor, query.cursor),
      ))
      .orderBy(desc(reviews.createdAt), desc(reviews.id))
      .limit(query.limit + 1)

    const mapped: ReviewListItem[] = rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }))
    return paginate(mapped, query.limit)
  }

  static async replyToReview(org: ResolvedOrg, reviewId: string, reply: string) {
    const updated = await db
      .update(reviews)
      .set({ replyBody: reply, repliedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(reviews.id, reviewId), ownedBy(reviews, org)))
      .returning({ id: reviews.id })
    if (updated.length === 0) throw new AppError('Review not found.', 404, 'REVIEW_NOT_FOUND')
    return { ok: true as const }
  }
}
