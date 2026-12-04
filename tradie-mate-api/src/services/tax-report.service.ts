/**
 * Shared BAS / tax-report helpers for Panel facade and app earnings (ADR-0047).
 */
import { and, eq, gte, lt, sql, type SQL } from 'drizzle-orm'
import type { ReportPeriod, TaxReportResponse } from '@tradiemate/contracts'
import { db } from '../config/db'
import { invoices } from '../db/schema/invoices'
import { organisations } from '../db/schema/teams'
import type { ResolvedOrg } from './internal-org.service'
import { dayInTimezone, resolveReportWindow, windowLastDay } from './internal-facade.service'
import { orgHasActiveExpense, sumActiveExpenseGst } from './expense.service'

const num = (v: unknown): number => {
  const n = Number(v ?? 0)
  return Number.isFinite(n) ? n : 0
}

function dayWindowSql(fromDay: string, days: number, timezone: string) {
  const tz = sql`${timezone}::text`
  const start = sql`((${fromDay}::date)::timestamp at time zone ${tz})`
  const end = sql`((${fromDay}::date + ${days}::int)::timestamp at time zone ${tz})`
  return { start, end }
}

function ownedInvoices(orgId: string) {
  return eq(invoices.orgId, orgId)
}

/** Current BAS quarter (cash basis). Null when the org is not GST-registered. */
export async function basQuarterForOrg(
  org: ResolvedOrg,
  now: Date = new Date(),
): Promise<NonNullable<TaxReportResponse['bas']> | null> {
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
      ownedInvoices(org.orgId),
      eq(invoices.status, 'PAID'),
      gte(invoices.paidAt, start as unknown as SQL),
      lt(invoices.paidAt, end as unknown as SQL),
    ))
  const gstCollectedCents = num(paid?.gst)
  const gstOnExpensesCents = await sumActiveExpenseGst(org.orgId, fromDay, days)
  return {
    from: fromDay,
    to: windowLastDay(fromDay, days),
    salesInclGstCents: num(paid?.total),
    gstCollectedCents,
    gstOnExpensesCents,
    basGstToPayCents: gstCollectedCents - gstOnExpensesCents,
  }
}

/** App tax report envelope (owner-only route). */
export async function buildAppTaxReport(
  org: ResolvedOrg,
  period: ReportPeriod,
  now: Date = new Date(),
): Promise<TaxReportResponse> {
  const { fromDay, days } = resolveReportWindow(period, undefined, now, org.timezone)
  const { start, end } = dayWindowSql(fromDay, days, org.timezone)
  const [paid] = await db
    .select({
      count: sql<string>`count(*)::bigint`,
      gst: sql<string>`coalesce(sum(${invoices.gstCents}), 0)::bigint`,
    })
    .from(invoices)
    .where(and(
      ownedInvoices(org.orgId),
      eq(invoices.status, 'PAID'),
      gte(invoices.paidAt, start as unknown as SQL),
      lt(invoices.paidAt, end as unknown as SQL),
    ))
  const paidCount = num(paid?.count)
  const hasExpense = await orgHasActiveExpense(org.orgId)
  const bas = await basQuarterForOrg(org, now)
  const periodExpenseGst = await sumActiveExpenseGst(org.orgId, fromDay, days)

  const exclusions = [
    'GST is counted on a cash basis, from paid invoices',
    'Draft, unpaid and void invoices are excluded',
    'Deleted expenses are excluded',
    ...(hasExpense ? [] : ['No expenses are recorded, so GST on expenses is zero']),
  ]

  return {
    period,
    from: fromDay,
    to: windowLastDay(fromDay, days),
    bas,
    exclusions,
    empty: paidCount === 0 && periodExpenseGst === 0,
  }
}

export { dayInTimezone }
