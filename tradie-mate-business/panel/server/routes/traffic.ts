import { and, eq, gte, sql } from 'drizzle-orm'
import type { FastifyPluginAsync } from 'fastify'
import { trafficBreakdownQuerySchema, trafficQuerySchema } from '@tradiemate/contracts'
import type { DB } from '@tradiemate/business-db'
import { trafficDaily, trafficEvents } from '@tradiemate/business-db/schema'
import { validation } from '../errors'

export type TrafficRouteOptions = { db: DB }

function rangeDays(range: '7d' | '30d' | '12m'): number {
  if (range === '7d') return 7
  if (range === '30d') return 30
  return 365
}

function dayString(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function emptyTotals() {
  return {
    visits: 0,
    calls: 0,
    requests: 0,
    bookings: 0,
    paidOnlineCents: 0,
    bySource: {} as Record<string, number>,
  }
}

export const trafficRoutes: FastifyPluginAsync<TrafficRouteOptions> = async (app, { db }) => {
  app.get('/v1/traffic', async (request) => {
    const session = await app.requireSession(request)
    await app.requirePlan(session.orgId, 'website')
    const parsed = trafficQuerySchema.safeParse(request.query)
    if (!parsed.success) throw validation('Invalid query', parsed.error.issues)
    const query = parsed.data

    const days = rangeDays(query.range)
    const end = new Date()
    const start = new Date(end)
    start.setUTCDate(start.getUTCDate() - days + 1)
    const prevEnd = new Date(start)
    prevEnd.setUTCDate(prevEnd.getUTCDate() - 1)
    const prevStart = new Date(prevEnd)
    prevStart.setUTCDate(prevStart.getUTCDate() - days + 1)

    async function loadWindow(from: Date, to: Date) {
      const filters = [
        eq(trafficDaily.orgId, session.orgId),
        gte(trafficDaily.day, dayString(from)),
        sql`${trafficDaily.day} <= ${dayString(to)}`,
      ]
      if (query.siteId) filters.push(eq(trafficDaily.siteId, query.siteId))

      const rows = await db
        .select({
          source: trafficDaily.source,
          visits: sql<number>`coalesce(sum(${trafficDaily.visits}), 0)::int`,
          calls: sql<number>`coalesce(sum(${trafficDaily.calls}), 0)::int`,
          requests: sql<number>`coalesce(sum(${trafficDaily.requests}), 0)::int`,
          bookings: sql<number>`coalesce(sum(${trafficDaily.bookings}), 0)::int`,
          paidOnlineCents: sql<number>`coalesce(sum(${trafficDaily.paidOnlineCents}), 0)::int`,
        })
        .from(trafficDaily)
        .where(and(...filters))
        .groupBy(trafficDaily.source)

      const totals = emptyTotals()
      for (const row of rows) {
        totals.visits += Number(row.visits)
        totals.calls += Number(row.calls)
        totals.requests += Number(row.requests)
        totals.bookings += Number(row.bookings)
        totals.paidOnlineCents += Number(row.paidOnlineCents)
        totals.bySource[row.source] = (totals.bySource[row.source] ?? 0) + Number(row.visits)
      }
      return totals
    }

    const current = await loadWindow(start, end)
    const previous = query.compare ? await loadWindow(prevStart, prevEnd) : null

    // One point per UTC day in the current range, zero-filled (ADR-0042 B3).
    const dayFilters = [
      eq(trafficDaily.orgId, session.orgId),
      gte(trafficDaily.day, dayString(start)),
      sql`${trafficDaily.day} <= ${dayString(end)}`,
    ]
    if (query.siteId) dayFilters.push(eq(trafficDaily.siteId, query.siteId))
    const perDay = await db
      .select({ day: trafficDaily.day, visits: sql<number>`coalesce(sum(${trafficDaily.visits}), 0)::int` })
      .from(trafficDaily)
      .where(and(...dayFilters))
      .groupBy(trafficDaily.day)
    const visitsByDay = new Map(perDay.map((r) => [String(r.day), Number(r.visits)]))
    const series = Array.from({ length: days }, (_, i) => {
      const date = dayString(new Date(start.getTime() + i * 86_400_000))
      return { date, visits: visitsByDay.get(date) ?? 0 }
    })

    return { range: query.range, current, previous, series }
  })

  app.get('/v1/traffic/breakdown', async (request) => {
    const session = await app.requireSession(request)
    await app.requirePlan(session.orgId, 'website')
    const query = trafficBreakdownQuerySchema.safeParse(request.query)
    if (!query.success) throw validation('Invalid query', query.error.issues)

    const since = new Date(Date.now() - 90 * 24 * 60 * 60_000)
    const filters = [eq(trafficEvents.orgId, session.orgId), gte(trafficEvents.occurredAt, since)]
    if (query.data.siteId) filters.push(eq(trafficEvents.siteId, query.data.siteId))

    const keyExpr =
      query.data.by === 'page'
        ? sql<string>`coalesce(${trafficEvents.path}, '/')`
        : sql<string>`coalesce(${trafficEvents.device}, 'other')`

    const rows = await db
      .select({
        key: keyExpr,
        count: sql<number>`count(*)::int`,
      })
      .from(trafficEvents)
      .where(and(...filters))
      .groupBy(keyExpr)
      .orderBy(sql`count(*) desc`)
      .limit(50)

    return {
      by: query.data.by,
      items: rows.map((r) => ({ key: r.key, count: Number(r.count) })),
      windowDays: 90 as const,
    }
  })
}
