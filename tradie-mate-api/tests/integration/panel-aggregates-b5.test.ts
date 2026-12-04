import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * ADR-0042 step B5 "Aggregates": revenue by person on the report's basis, and the quotes won this
 * month, read from a real database. Org B has nothing, so its aggregates are empty.
 * Runs only against the disposable loopback database (role c1_test).
 */
const fixtureUrl = process.env.C1_TEST_DATABASE_URL

describe.skipIf(!fixtureUrl)('ADR-0042 B5 aggregates', () => {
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
  const ids: Record<string, string> = {}

  async function register(): Promise<Org> {
    const res = await api.inject({
      method: 'POST', url: '/auth/email/register',
      payload: { email: `b5-${randomUUID()}@example.test`, password: 'LocalB5Fixture123!',
        first_name: 'Bee', last_name: 'Five', trade_type: 'OTHER' },
    })
    expect(res.statusCode, res.body).toBe(201)
    const accountId = res.json().data.tradie_id as string
    const [p] = await sql`select org_id from profiles where account_id = ${accountId}`
    return { accountId, orgId: p.org_id as string }
  }

  /** An instant `hour` hours after the local midnight starting `day`. */
  const at = (day: string, hour: number) =>
    sql`((${day}::date)::timestamp + ${hour}::numeric * interval '1 hour') at time zone ${tz}`

  async function job(o: Org, title: string, profileId: string | null) {
    const [row] = await sql`insert into jobs (org_id, tradie_id, customer_id, title, address, status, assigned_profile_id)
      values (${o.orgId}, ${o.accountId}, ${ids.sam}, ${title}, '1 Test St', 'INVOICED', ${profileId}) returning id`
    return row.id as string
  }

  /** A paid invoice; `jobId` null means nobody is assigned. Subtotal is the report's basis (ex GST). */
  async function paid(o: Org, jobId: string | null, subtotal: number, paidAt: ReturnType<typeof sql>) {
    seq += 1
    await sql`insert into invoices (org_id, tradie_id, customer_id, job_id, invoice_number, sequence_number, status,
        subtotal_cents, gst_cents, total_cents, paid_cents, paid_at)
      values (${o.orgId}, ${o.accountId}, ${ids.sam}, ${jobId}, ${`INV-B5-${seq}`}, ${5000 + seq}, 'PAID',
        ${subtotal}, ${subtotal / 10}, ${subtotal + subtotal / 10}, ${subtotal + subtotal / 10}, ${paidAt})`
  }

  async function quote(o: Org, status: string, totalCents: number, decidedAt: ReturnType<typeof sql>, jobId: string | null = null) {
    const [q] = await sql`insert into quotes (org_id, customer_id, job_id, status, total_cents, gst_cents)
      values (${o.orgId}, ${ids.sam}, ${jobId}, ${status}, ${totalCents}, 0) returning id`
    await sql`insert into quote_events (org_id, quote_id, kind, at) values (${o.orgId}, ${q.id}, ${status}, ${decidedAt})`
    return q.id as string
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
    const tinaAccount = await register()
    const [owner] = await sql`update profiles set display_name = 'Olive Owner' where org_id = ${A.orgId} and account_id = ${A.accountId} returning id`
    ids.owner = owner.id as string
    const [tina] = await sql`insert into profiles (org_id, account_id, role, display_name, status)
      values (${A.orgId}, ${tinaAccount.accountId}, 'tradie', 'Tina Tradie', 'active') returning id`
    ids.tina = tina.id as string

    const [org] = await sql`select coalesce(timezone, 'Australia/Brisbane') as tz from organisations where id = ${A.orgId}`
    tz = org.tz as string
    const [d] = await sql`with t as (select (now() at time zone ${tz})::date as today)
      select to_char(date_trunc('month', today), 'YYYY-MM-DD') as month_start,
        to_char(date_trunc('month', today) - interval '1 month', 'YYYY-MM-DD') as prev_start
      from t`
    monthStart = d.month_start as string
    prevStart = d.prev_start as string

    const [c] = await sql`insert into customers (org_id, tradie_id, name, phone) values (${A.orgId}, ${A.accountId}, 'Sam Lee', '0400111222') returning id`
    ids.sam = c.id as string

    // Revenue this month: Tina 20000 + 10000, the owner 10000, and 5000 with nobody assigned.
    await paid(A, await job(A, 'Tina one', ids.tina), 20000, at(monthStart, 0.5))
    await paid(A, await job(A, 'Tina two', ids.tina), 10000, at(monthStart, 0.5))
    await paid(A, await job(A, 'Owner job', ids.owner), 10000, at(monthStart, 0.5))
    await paid(A, null, 5000, at(monthStart, 0.5))
    // Last month: not in this month's report.
    await paid(A, await job(A, 'Tina last month', ids.tina), 700000, at(prevStart, 10))

    // Quotes won this month: six, so the list stops at the five largest.
    ids.kitchenJob = await job(A, 'Kitchen reno', null)
    ids.kitchen = await quote(A, 'accepted', 100000, at(monthStart, 0.75), ids.kitchenJob)
    ids.hotWater = await quote(A, 'accepted', 90000, at(monthStart, 0.75))
    await sql`insert into quote_items (org_id, quote_id, description, qty, kind, unit_price_cents, line_total_cents, gst_cents, sort_order)
      values (${A.orgId}, ${ids.hotWater}, 'Replace hot water unit', 1, 'labour', 90000, 90000, 0, 1)`
    for (const cents of [80000, 70000, 60000, 50000]) await quote(A, 'accepted', cents, at(monthStart, 0.75))
    // Not won this month: a large decline, and a large win last month.
    await quote(A, 'declined', 999000, at(monthStart, 0.75))
    await quote(A, 'accepted', 500000, at(prevStart, 10))
  })

  afterAll(async () => {
    await api?.close()
    await sql?.end()
  })

  it('reports split revenue by person on the same basis as revenueCents', async () => {
    const report = await get(A, '/reports?period=month')
    expect(report.revenueCents).toBe(45000)
    expect(report.byProfile).toEqual([
      { profileId: ids.tina, name: 'Tina Tradie', revenueCents: 30000 },
      { profileId: ids.owner, name: 'Olive Owner', revenueCents: 10000 },
      { profileId: null, name: null, revenueCents: 5000 },
    ])
    const total = report.byProfile.reduce((sum: number, p: { revenueCents: number }) => sum + p.revenueCents, 0)
    expect(total).toBe(report.revenueCents)

    expect((await get(B, '/reports?period=month')).byProfile).toEqual([])
  })

  it('quotes summary lists the quotes won this month, largest five', async () => {
    const { won } = await get(A, '/quotes/summary')
    expect(won.count).toBe(6)
    expect(won.totalCents).toBe(450000)
    expect(won.items.map((q: { totalCents: number }) => q.totalCents)).toEqual([100000, 90000, 80000, 70000, 60000])
    expect(won.items[0]).toEqual({ quoteId: ids.kitchen, customerName: 'Sam Lee', jobTitle: 'Kitchen reno', totalCents: 100000 })
    expect(won.items[1]).toEqual({ quoteId: ids.hotWater, customerName: 'Sam Lee', jobTitle: 'Replace hot water unit', totalCents: 90000 })
    expect(won.items[2].jobTitle).toBeNull()

    expect((await get(B, '/quotes/summary')).won).toEqual({ count: 0, totalCents: 0, items: [] })
  })
})
