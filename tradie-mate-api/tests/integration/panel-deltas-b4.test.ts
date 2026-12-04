import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * ADR-0042 step B4 "Period deltas": the previous calendar period cut to the same elapsed days,
 * read from a real database. Org B has no history, so its comparisons are null.
 * Runs only against the disposable loopback database (role c1_test).
 */
const fixtureUrl = process.env.C1_TEST_DATABASE_URL

describe.skipIf(!fixtureUrl)('ADR-0042 B4 period deltas', () => {
  let api: FastifyInstance
  let sql: ReturnType<typeof postgres>
  let headers: Record<string, string>
  let seq = 0

  type Org = { accountId: string; orgId: string }
  let A: Org
  let B: Org
  let tz: string
  let monthStart: string
  let prevStart: string
  let today: string
  let elapsed: number
  let prevLength: number
  const ids: Record<string, string> = {}

  async function register(): Promise<Org> {
    const res = await api.inject({
      method: 'POST', url: '/auth/email/register',
      payload: { email: `b4-${randomUUID()}@example.test`, password: 'LocalB4Fixture123!',
        first_name: 'Bee', last_name: 'Four', trade_type: 'OTHER' },
    })
    expect(res.statusCode, res.body).toBe(201)
    const accountId = res.json().data.tradie_id as string
    const [p] = await sql`select org_id from profiles where account_id = ${accountId}`
    return { accountId, orgId: p.org_id as string }
  }

  /** An instant `dayOffset` days and `hour` hours after the local midnight starting `day`. */
  const at = (day: string, dayOffset: number, hour: number) =>
    sql`((${day}::date + ${dayOffset}::int)::timestamp + ${hour}::numeric * interval '1 hour') at time zone ${tz}`

  async function paid(o: Org, customerId: string, subtotal: number, paidAt: ReturnType<typeof sql>) {
    seq += 1
    await sql`insert into invoices (org_id, tradie_id, customer_id, invoice_number, sequence_number, status,
        subtotal_cents, gst_cents, total_cents, paid_cents, paid_at)
      values (${o.orgId}, ${o.accountId}, ${customerId}, ${`INV-B4-${seq}`}, ${4000 + seq}, 'PAID',
        ${subtotal}, ${subtotal / 10}, ${subtotal + subtotal / 10}, ${subtotal + subtotal / 10}, ${paidAt})`
  }

  /** A decided quote: sent `replyHours` before its decision event. */
  async function decided(o: Org, customerId: string, status: string, totalCents: number, decidedAt: ReturnType<typeof sql>, replyHours: number) {
    const [q] = await sql`insert into quotes (org_id, customer_id, status, total_cents, gst_cents)
      values (${o.orgId}, ${customerId}, ${status}, ${totalCents}, 0) returning id`
    await sql`insert into quote_events (org_id, quote_id, kind, at) values
      (${o.orgId}, ${q.id}, 'sent', (${decidedAt}) - make_interval(hours => ${replyHours})),
      (${o.orgId}, ${q.id}, ${status}, ${decidedAt})`
  }

  const get = async (o: Org, path: string) => {
    const res = await api.inject({ method: 'GET', url: `/internal/orgs/${o.orgId}${path}`, headers })
    expect(res.statusCode, `${path}: ${res.body}`).toBe(200)
    return res.json().data
  }

  beforeAll(async () => {
    const url = new URL(fixtureUrl!)
    if (url.hostname !== '127.0.0.1' || url.username !== 'c1_test' || process.env.DATABASE_URL !== fixtureUrl) {
      throw new Error('Use the disposable loopback database with role c1_test.')
    }
    sql = postgres(fixtureUrl!, { max: 2 })
    const { env } = await import('../../src/config/env')
    headers = { authorization: `Bearer ${env.INTERNAL_SERVICE_TOKEN}` }
    const { buildApp } = await import('../../src/app')
    api = await buildApp()

    A = await register()
    B = await register()
    const [org] = await sql`select coalesce(timezone, 'Australia/Brisbane') as tz from organisations where id = ${A.orgId}`
    tz = org.tz as string
    const [d] = await sql`with t as (select (now() at time zone ${tz})::date as today)
      select to_char(today, 'YYYY-MM-DD') as today,
        to_char(date_trunc('month', today), 'YYYY-MM-DD') as month_start,
        to_char(date_trunc('month', today) - interval '1 month', 'YYYY-MM-DD') as prev_start,
        (today - date_trunc('month', today)::date + 1) as elapsed,
        (date_trunc('month', today)::date - (date_trunc('month', today) - interval '1 month')::date) as prev_length
      from t`
    today = d.today as string
    monthStart = d.month_start as string
    prevStart = d.prev_start as string
    elapsed = Number(d.elapsed)
    prevLength = Number(d.prev_length)

    const [c] = await sql`insert into customers (org_id, tradie_id, name, phone) values (${A.orgId}, ${A.accountId}, 'Sam Lee', '0400111222') returning id`
    ids.sam = c.id as string

    // This month: one paid invoice (subtotal 10000) at 00:30 on the 1st, so it is always "to date".
    await paid(A, ids.sam, 10000, at(monthStart, 0, 0.5))
    // Previous month, inside the cut: subtotal 20000, and a completed job.
    await paid(A, ids.sam, 20000, at(prevStart, 0, 10))
    await sql`insert into jobs (org_id, tradie_id, customer_id, title, address, status, completed_at)
      values (${A.orgId}, ${A.accountId}, ${ids.sam}, 'Last month job', '1 Test St', 'COMPLETED', ${at(prevStart, 0, 11)})`
    // Previous month, after the cut (only when the previous month runs past today's day number).
    if (elapsed < prevLength) await paid(A, ids.sam, 500000, at(prevStart, elapsed, 10))
    // Two months ago: outside every comparison.
    await paid(A, ids.sam, 900000, sql`(${prevStart}::date - 10)::timestamp at time zone ${tz}`)

    // Quotes decided this month (to date): accepted 100000 after 4 h, declined after 2 h.
    await decided(A, ids.sam, 'accepted', 100000, at(monthStart, 0, 0.75), 4)
    await decided(A, ids.sam, 'declined', 40000, at(monthStart, 0, 0.5), 2)
    // Previous month inside the cut: accepted 50000 after 5 h, expired (no reply).
    await decided(A, ids.sam, 'accepted', 50000, at(prevStart, 0, 12), 5)
    const [exp] = await sql`insert into quotes (org_id, customer_id, status, total_cents, gst_cents)
      values (${A.orgId}, ${ids.sam}, 'expired', 70000, 0) returning id`
    await sql`insert into quote_events (org_id, quote_id, kind, at) values (${A.orgId}, ${exp.id}, 'expired', ${at(prevStart, 0, 13)})`
    // Two months ago: not in either window.
    await decided(A, ids.sam, 'accepted', 999000, sql`(${prevStart}::date - 10)::timestamp at time zone ${tz}`, 1)
    // Waiting: one sent quote.
    const [w] = await sql`insert into quotes (org_id, customer_id, status, total_cents, gst_cents)
      values (${A.orgId}, ${ids.sam}, 'sent', 30000, 0) returning id`
    await sql`insert into quote_events (org_id, quote_id, kind, at) values (${A.orgId}, ${w.id}, 'sent', now())`
  })

  afterAll(async () => {
    await api?.close()
    await sql?.end()
  })

  it('overview compares paid this month with the previous month to the same day', async () => {
    const { money } = await get(A, '/overview')
    expect(money.paidThisMonthCents).toBe(11000)
    expect(money.paidPreviousMonthToDateCents).toBe(22000) // the after-cut and older payments are excluded
    expect((await get(B, '/overview')).money.paidPreviousMonthToDateCents).toBeNull()
  })

  it('reports carry the previous period cut to the same elapsed days', async () => {
    const report = await get(A, '/reports?period=month')
    expect(report).toMatchObject({ from: monthStart, to: today, revenueCents: 10000 })
    const lastDay = new Date(Date.parse(`${prevStart}T00:00:00Z`) + (Math.min(elapsed, prevLength) - 1) * 86_400_000).toISOString().slice(0, 10)
    expect(report.previous).toEqual({
      from: prevStart, to: lastDay, revenueCents: 20000, jobsCount: 1, averageJobCents: 20000, repeatRate: 0,
    })
    expect((await get(B, '/reports?period=month')).previous).toBeNull()
  })

  it('quotes summary is month to date by decision date, with the previous month to the same day', async () => {
    const q = await get(A, '/quotes/summary')
    expect(q).toMatchObject({
      periodFrom: monthStart,
      periodTo: today,
      winRate: 0.5, // accepted 1 of 2 decided this month; the older and previous-month quotes do not count
      averageReplyHours: 3,
      averageWonCents: 100000,
      waitingCount: 1,
      waitingCents: 30000,
      previous: { winRate: 0.5, averageReplyHours: 5, averageWonCents: 50000 },
    })
    expect(q.exclusions.join(' ')).toMatch(/this month/i)

    const empty = await get(B, '/quotes/summary')
    expect(empty).toMatchObject({ winRate: null, averageReplyHours: null, averageWonCents: null, waitingCount: 0, previous: null })
  })
})
