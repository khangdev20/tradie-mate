import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * ADR-0042 step B2 "Money": balances, counts, forecast (money in only), sales including GST and
 * the BAS quarter, read from a real database. Org B holds look-alike rows that must never count
 * in org A. Runs only against the disposable loopback database (role c1_test).
 */
const fixtureUrl = process.env.C1_TEST_DATABASE_URL

describe.skipIf(!fixtureUrl)('ADR-0042 B2 money', () => {
  let api: FastifyInstance
  let sql: ReturnType<typeof postgres>
  let headers: Record<string, string>
  let seq = 0

  type Org = { accountId: string; orgId: string }
  let A: Org
  let B: Org
  let tz: string
  let today: string
  let quarterStart: string
  const ids: Record<string, string> = {}

  async function register(): Promise<Org> {
    const res = await api.inject({
      method: 'POST', url: '/auth/email/register',
      payload: { email: `b2-${randomUUID()}@example.test`, password: 'LocalB2Fixture123!',
        first_name: 'Bee', last_name: 'Two', trade_type: 'OTHER' },
    })
    expect(res.statusCode, res.body).toBe(201)
    const accountId = res.json().data.tradie_id as string
    const [p] = await sql`select org_id from profiles where account_id = ${accountId}`
    return { accountId, orgId: p.org_id as string }
  }

  async function customer(o: Org, name: string) {
    const [row] = await sql`insert into customers (org_id, tradie_id, name, phone)
      values (${o.orgId}, ${o.accountId}, ${name}, '0400111222') returning id`
    return row.id as string
  }

  /** `paidAt`: SQL for the paid instant (paid invoices only). `dueInDays` may be negative. */
  async function invoice(o: Org, customerId: string, status: string, extra: { paidCents?: number; dueInDays?: number; paidAt?: ReturnType<typeof sql> } = {}) {
    seq += 1
    const paid = status === 'PAID'
    await sql`insert into invoices (org_id, tradie_id, customer_id, invoice_number, sequence_number, status,
        subtotal_cents, gst_cents, total_cents, paid_cents, paid_at, due_at)
      values (${o.orgId}, ${o.accountId}, ${customerId}, ${`INV-B2-${seq}`}, ${2000 + seq}, ${status},
        10000, 1000, 11000, ${extra.paidCents ?? (paid ? 11000 : 0)}, ${paid ? (extra.paidAt ?? sql`now()`) : null},
        now() + make_interval(days => ${extra.dueInDays ?? 14}))`
  }

  async function expense(o: Org, gstCents: number, spentOn: ReturnType<typeof sql>) {
    await sql`insert into expenses (org_id, supplier, amount_cents, gst_cents, spent_on)
      values (${o.orgId}, 'Reece', ${gstCents * 11}, ${gstCents}, ${spentOn})`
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
    await sql`update organisations set gst_registered = true where id = ${A.orgId}`
    await sql`update organisations set gst_registered = false where id = ${B.orgId}`
    const [org] = await sql`select coalesce(timezone, 'Australia/Brisbane') as tz from organisations where id = ${A.orgId}`
    tz = org.tz as string
    const [days] = await sql`select to_char((now() at time zone ${tz})::date, 'YYYY-MM-DD') as today,
      to_char(date_trunc('quarter', now() at time zone ${tz}), 'YYYY-MM-DD') as quarter_start`
    today = days.today as string
    quarterStart = days.quarter_start as string
    const lastQuarter = sql`((date_trunc('quarter', now() at time zone ${tz}) - interval '1 day') at time zone ${tz})`
    const lastQuarterDay = sql`(date_trunc('quarter', now() at time zone ${tz}) - interval '1 day')::date`

    // Org A
    ids.sam = await customer(A, 'Sam Lee')
    ids.lee = await customer(A, 'Lee Wong')
    ids.priya = await customer(A, 'Priya Shah')
    ids.far = await customer(A, 'Far Future')
    await invoice(A, ids.sam, 'SENT', { paidCents: 1000, dueInDays: 14 }) // owes 10000, due within 30 days
    await invoice(A, ids.sam, 'OVERDUE', { dueInDays: -20 }) // owes 11000, overdue
    await invoice(A, ids.lee, 'SENT', { dueInDays: -5 }) // owes 11000, overdue by the due date rule
    await invoice(A, ids.far, 'SENT', { dueInDays: 45 }) // owes 11000, not due within 30 days
    await invoice(A, ids.priya, 'PAID') // this month, this quarter
    await invoice(A, ids.priya, 'PAID', { paidAt: lastQuarter }) // last quarter
    await invoice(A, ids.priya, 'DRAFT')
    await invoice(A, ids.priya, 'VOID')
    await expense(A, 300, sql`(now() at time zone ${tz})::date`)
    await expense(A, 500, lastQuarterDay)

    // Org B: never counted in A, not GST registered, no expenses.
    const bCustomer = await customer(B, 'Other Org Customer')
    await invoice(B, bCustomer, 'OVERDUE', { dueInDays: -3 })
    await invoice(B, bCustomer, 'PAID')
  })

  afterAll(async () => {
    await api?.close()
    await sql?.end()
  })

  it('customers carry owed and overdue balances', async () => {
    const { items } = await get(A, '/customers?limit=100')
    const byName = new Map(items.map((c: { name: string }) => [c.name, c]))
    expect(byName.get('Sam Lee')).toMatchObject({ owedCents: 21000, overdueCents: 11000 })
    expect(byName.get('Lee Wong')).toMatchObject({ owedCents: 11000, overdueCents: 11000 })
    expect(byName.get('Far Future')).toMatchObject({ owedCents: 11000, overdueCents: 0 })
    expect(byName.get('Priya Shah')).toMatchObject({ owedCents: 0, overdueCents: 0 }) // paid, draft and void do not count

    expect(await get(A, `/customers/${ids.sam}`)).toMatchObject({ owedCents: 21000, overdueCents: 11000 })
  })

  it('owing=true filters on the server, so paging stays correct', async () => {
    const seen: string[] = []
    let cursor: string | null = null
    do {
      const page: { items: Array<{ name: string }>; nextCursor: string | null } =
        await get(A, `/customers?owing=true&limit=1${cursor ? `&cursor=${cursor}` : ''}`)
      expect(page.items.length).toBeLessThanOrEqual(1)
      seen.push(...page.items.map((c) => c.name))
      cursor = page.nextCursor
    } while (cursor)
    expect(seen.sort()).toEqual(['Far Future', 'Lee Wong', 'Sam Lee'])
  })

  it('cursor paging keeps microsecond order: rows inside one millisecond are not skipped', async () => {
    // Defect found in B2: the anchor went through a JS Date (milliseconds), so later rows in the
    // same millisecond fell before it and were never returned.
    const names = ['Micro One', 'Micro Two', 'Micro Three']
    for (const [i, name] of names.entries()) {
      await sql`insert into customers (org_id, tradie_id, name, phone, created_at)
        values (${B.orgId}, ${B.accountId}, ${name}, '0400111222', (${`2026-01-01T00:00:00.000${i + 1}00Z`}::text)::timestamptz)`
    }
    const seen: string[] = []
    let cursor: string | null = null
    do {
      const page: { items: Array<{ name: string }>; nextCursor: string | null } =
        await get(B, `/customers?limit=1${cursor ? `&cursor=${cursor}` : ''}`)
      seen.push(...page.items.map((c) => c.name))
      cursor = page.nextCursor
    } while (cursor)
    const [{ micros }] = await sql`select count(distinct created_at)::int as micros from customers where org_id = ${B.orgId} and name like 'Micro%'`
    expect(micros).toBe(3) // three distinct instants, all inside one millisecond
    expect(seen.filter((n) => n.startsWith('Micro'))).toEqual(['Micro Three', 'Micro Two', 'Micro One'])
  })

  it('payments summary counts invoices, owed and overdue', async () => {
    expect(await get(A, '/payments/summary')).toMatchObject({
      owedCents: 43000, overdueCents: 22000, invoiceCount: 8, owedCount: 4, overdueCount: 2,
    })
  })

  it('overview adds the 30-day forecast (money in only), counts and what is yours after BAS', async () => {
    const { money } = await get(A, '/overview')
    expect(money).toMatchObject({
      paidThisMonthCents: 11000,
      gstCents: 1000,
      keepForBasCents: 700,
      afterBasCents: 10300,
      expectedNext30Cents: 32000, // due within 30 days, overdue included; the 45-day invoice is not
      expectedNext30Count: 3,
      owedCount: 4,
      overdueCount: 2,
    })
  })

  it('reports give the period range, sales including GST and the current BAS quarter', async () => {
    const quarter = await get(A, '/reports?period=quarter')
    expect(quarter).toMatchObject({
      from: quarterStart, to: today, revenueCents: 10000, salesInclGstCents: 11000,
      bas: { from: quarterStart, to: today, salesInclGstCents: 11000, gstCollectedCents: 1000, gstOnExpensesCents: 300, basGstToPayCents: 700 },
    })
    expect(quarter.weeklySalesInclGstCents.reduce((a: number, b: number) => a + b, 0)).toBe(11000)
    expect(quarter.exclusions.join(' ')).toMatch(/cash basis/i)
    expect(quarter.exclusions.join(' ')).not.toMatch(/no expenses/i)

    // The BAS block is always the current quarter, whatever period is selected.
    const month = await get(A, '/reports?period=month')
    const year = await get(A, '/reports?period=year')
    expect(month.bas).toEqual(quarter.bas)
    expect(year.bas).toEqual(quarter.bas)
    expect(year.salesInclGstCents).toBeGreaterThanOrEqual(11000)
  })

  it('GST to pay is signed: more GST on expenses than collected is a refund', async () => {
    await expense(A, 1500, sql`(now() at time zone ${tz})::date`)
    const { bas } = await get(A, '/reports?period=quarter')
    expect(bas).toMatchObject({ gstCollectedCents: 1000, gstOnExpensesCents: 1800, basGstToPayCents: -800 })
  })

  it('a business that is not GST registered gets no BAS block; no expenses is said out loud', async () => {
    const reports = await get(B, '/reports?period=quarter')
    expect(reports.bas).toBeNull()
    expect(reports.exclusions.join(' ')).toMatch(/no expenses/i)
    expect(await get(B, '/payments/summary')).toMatchObject({ invoiceCount: 2, owedCount: 1, overdueCount: 1 })
  })
})
