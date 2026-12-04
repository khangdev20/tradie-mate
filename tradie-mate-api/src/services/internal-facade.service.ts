import { and, asc, desc, eq, gt, gte, inArray, isNull, lt, ne, or, sql, type SQL } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import type {
  AssignJobBody,
  CustomerDetail,
  CustomerSummary,
  InvoiceListItem,
  Overview,
  PanelContextResponse,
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
import { quoteEvents, quotes } from '../db/schema/quotes'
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

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || 'there'
}

async function cursorAnchor(
  table: 'customers' | 'invoices' | 'quotes' | 'reviews',
  org: ResolvedOrg,
  cursor: string | undefined,
): Promise<string | null> {
  if (!cursor) return null
  const source = { customers, invoices, quotes, reviews }[table]
  const where = table === 'quotes'
    ? and(eq(quotes.id, cursor), eq(quotes.orgId, org.orgId))
    : and(eq(source.id, cursor), ownedBy(source as unknown as OwnedTable, org))
  const [row] = await db.select({ createdAt: source.createdAt }).from(source as typeof customers).where(where).limit(1)
  if (!row) throw new AppError('Invalid cursor.', 422, 'INVALID_CURSOR')
  return row.createdAt.toISOString()
}

const keysetBefore = (createdAt: AnyPgColumn, id: AnyPgColumn, anchor: string | null, cursor: string | undefined) =>
  anchor && cursor ? sql`(${createdAt}, ${id}) < (${anchor}::timestamptz, ${cursor}::uuid)` : undefined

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

  static async listCustomers(org: ResolvedOrg, query: { cursor?: string; limit: number }) {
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
      })
      .from(customers)
      .where(and(ownedBy(customers, org), keysetBefore(customers.createdAt, customers.id, anchor, query.cursor)))
      .orderBy(desc(customers.createdAt), desc(customers.id))
      .limit(query.limit + 1)

    const mapped: CustomerSummary[] = rows.map((r) => ({
      ...r,
      source: r.source,
      lastJobAt: r.lastJobAt?.toISOString() ?? null,
    }))
    return paginate(mapped, query.limit)
  }

  static async getCustomer(org: ResolvedOrg, customerId: string): Promise<CustomerDetail> {
    const [r] = await db
      .select()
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
    }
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
      })
      .from(invoices)
      .leftJoin(customers, eq(customers.id, invoices.customerId))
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
    const { fromDay, days } = resolveReportWindow(query.period, query.from, new Date(), org.timezone)
    const rangeStartSql = sql`((${fromDay}::date)::timestamp at time zone ${tzText(org.timezone)})`
    const rangeEndSql = sql`(((${fromDay}::date + ${days}::int))::timestamp at time zone ${tzText(org.timezone)})`

    const startRows = await db.execute(sql`select ${rangeStartSql} as t`)
    const rangeStart = new Date((startRows as unknown as Array<{ t: Date | string }>)[0]!.t)

    const paidRows = await db
      .select({
        paidAt: invoices.paidAt,
        subtotalCents: invoices.subtotalCents,
        gstCents: invoices.gstCents,
      })
      .from(invoices)
      .where(and(
        ownedBy(invoices, org),
        eq(invoices.status, 'PAID'),
        gte(invoices.paidAt, rangeStartSql as unknown as SQL),
        lt(invoices.paidAt, rangeEndSql as unknown as SQL),
      ))
      .limit(REPORT_ROW_CAP)

    let revenueCents = 0
    let gstCollected = 0
    const dated: Array<{ paidAt: Date; revenueCents: number }> = []
    for (const r of paidRows) {
      revenueCents += r.subtotalCents
      gstCollected += r.gstCents
      if (r.paidAt) dated.push({ paidAt: r.paidAt, revenueCents: r.subtotalCents })
    }

    const [jobAgg] = await db
      .select({ count: sql<string>`count(*)::bigint` })
      .from(jobs)
      .where(and(
        ownedBy(jobs, org),
        inArray(jobs.status, ['COMPLETED', 'INVOICED']),
        gte(jobs.completedAt, rangeStartSql as unknown as SQL),
        lt(jobs.completedAt, rangeEndSql as unknown as SQL),
      ))
    const jobsCount = num(jobAgg?.count)

    const [repeatAgg] = await db
      .select({
        total: sql<string>`count(distinct ${customers.id})::bigint`,
        repeat: sql<string>`(count(distinct ${customers.id}) filter (where ${customers.totalJobs} > 1))::bigint`,
      })
      .from(invoices)
      .innerJoin(customers, eq(customers.id, invoices.customerId))
      .where(and(
        ownedBy(invoices, org),
        eq(invoices.status, 'PAID'),
        gte(invoices.paidAt, rangeStartSql as unknown as SQL),
        lt(invoices.paidAt, rangeEndSql as unknown as SQL),
      ))
    const repeatTotal = num(repeatAgg?.total)

    const [expAgg] = await db
      .select({ gst: sql<string>`coalesce(sum(${expenses.gstCents}), 0)::bigint` })
      .from(expenses)
      .where(and(
        eq(expenses.orgId, org.orgId),
        sql`${expenses.spentOn} >= ${fromDay}::date`,
        sql`${expenses.spentOn} < (${fromDay}::date + ${days}::int)`,
      ))

    return {
      period: query.period,
      revenueCents,
      jobsCount,
      averageJobCents: jobsCount > 0 ? Math.round(revenueCents / jobsCount) : 0,
      repeatRate: repeatTotal > 0 ? Math.round((num(repeatAgg?.repeat) / repeatTotal) * 1000) / 1000 : null,
      weeklyRevenueCents: weeklyBuckets(dated, rangeStart, days),
      basGstCollectedCents: gstCollected,
      basGstOnExpensesCents: num(expAgg?.gst),
      exclusions: [
        'Revenue is shown ex GST and counts paid invoices only',
        'Draft, unpaid and void invoices are excluded',
        'Expenses without a recorded GST amount add no credit',
      ],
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
      .select({ id: invoices.id, number: invoices.invoiceNumber })
      .from(invoices)
      .where(and(
        ownedBy(invoices, org),
        or(eq(invoices.status, 'OVERDUE'), and(eq(invoices.status, 'SENT'), lt(invoices.dueAt, sql`now()`))),
      ))
      .orderBy(asc(invoices.dueAt))
      .limit(5)

    const reviewRows = await db
      .select({ id: reviews.id })
      .from(reviews)
      .where(and(ownedBy(reviews, org), isNull(reviews.replyBody)))
      .orderBy(desc(reviews.createdAt))
      .limit(5)

    const staleBefore = new Date(Date.now() - QUOTE_NUDGE_AFTER_DAYS * DAY_MS)
    const staleQuotes = await db
      .select({ id: quotes.id })
      .from(quotes)
      .where(and(eq(quotes.orgId, org.orgId), eq(quotes.status, 'sent'), lt(quotes.createdAt, staleBefore)))
      .orderBy(asc(quotes.createdAt))
      .limit(5)

    const recent = await db
      .select({
        invoiceId: invoices.id,
        amountCents: invoices.totalCents,
        paidAt: invoices.paidAt,
        customerName: customers.name,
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

    return {
      money: { ...money, keepForBasCents },
      today: todayRows.map((r) => ({
        jobId: r.jobId,
        title: r.title,
        suburb: r.suburb,
        scheduledAt: r.scheduledAt?.toISOString() ?? null,
        status: r.status,
        profileId: r.profileId ?? null,
        profileName: r.profileName ?? null,
      })),
      needsAttention: [
        ...overdueRows.map((r) => ({ kind: 'invoice_overdue' as const, id: r.id, label: `Invoice ${r.number} is overdue` })),
        ...reviewRows.map((r) => ({ kind: 'review_reply' as const, id: r.id, label: 'A review needs a reply' })),
        ...staleQuotes.map((r) => ({ kind: 'quote_stale' as const, id: r.id, label: 'A quote has had no answer' })),
      ],
      recentPayments: recent.flatMap((r) =>
        r.paidAt
          ? [{ invoiceId: r.invoiceId, amountCents: r.amountCents, paidAt: r.paidAt.toISOString(), customerName: r.customerName }]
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
      })
      .from(jobs)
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
      }
      const name = r.profileId ? names.get(r.profileId) : undefined
      if (!r.profileId || !name) {
        unassigned.push({ jobId: r.jobId, title: r.title, suburb: r.suburb, scheduledAt: job.scheduledAt, status: r.status })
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

  static async quotesSummary(org: ResolvedOrg): Promise<QuotesSummary> {
    const byStatus = await db
      .select({
        status: quotes.status,
        count: sql<string>`count(*)::bigint`,
        cents: sql<string>`coalesce(sum(${quotes.totalCents}), 0)::bigint`,
      })
      .from(quotes)
      .where(eq(quotes.orgId, org.orgId))
      .groupBy(quotes.status)

    const stat = (s: string) => byStatus.find((r) => r.status === s)
    const accepted = num(stat('accepted')?.count)
    const decided = accepted + num(stat('declined')?.count) + num(stat('expired')?.count)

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
      where q.org_id = ${org.orgId}
    `)
    const hours = (replyRows as unknown as Array<{ hours: string | number | null }>)[0]?.hours

    const nudgeEligibleCount = (await this.nudgeCandidates(org)).length

    return {
      winRate: decided > 0 ? Math.round((accepted / decided) * 1000) / 1000 : null,
      waitingCents: num(stat('sent')?.cents),
      averageReplyHours: hours === null || hours === undefined ? null : Math.round(Number(hours) * 10) / 10,
      exclusions: ['Draft quotes are not counted', 'Win rate counts accepted against accepted, declined and expired quotes'],
      nudgeEligibleCount,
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
      })
      .from(quotes)
      .leftJoin(customers, and(eq(customers.orgId, quotes.orgId), eq(customers.id, quotes.customerId)))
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
    return {
      averageRating: count > 0 && agg?.avg !== null && agg?.avg !== undefined ? Math.round(Number(agg.avg) * 10) / 10 : null,
      count,
      needsReplyCount: num(agg?.needsReply),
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
      })
      .from(reviews)
      .leftJoin(jobs, and(eq(jobs.id, reviews.jobId), eq(jobs.orgId, reviews.orgId)))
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
