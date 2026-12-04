import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * ADR-0042 step B1 "Links and identity": every new field read from a real database, with a
 * second organisation holding look-alike rows that must never show up (two-org isolation).
 * Runs only against the disposable loopback database (role c1_test).
 */
const fixtureUrl = process.env.C1_TEST_DATABASE_URL

describe.skipIf(!fixtureUrl)('ADR-0042 B1 links and identity', () => {
  let api: FastifyInstance
  let sql: ReturnType<typeof postgres>
  let headers: Record<string, string>
  let seq = 0

  type Org = { accountId: string; orgId: string; ownerProfileId: string }
  let A: Org
  let B: Org
  let tina: { accountId: string; profileId: string }
  let invitedAccount: string
  const ids: Record<string, string> = {}

  async function register(): Promise<Org> {
    const res = await api.inject({
      method: 'POST', url: '/auth/email/register',
      payload: { email: `b1-${randomUUID()}@example.test`, password: 'LocalB1Fixture123!',
        first_name: 'Bee', last_name: 'One', trade_type: 'OTHER' },
    })
    expect(res.statusCode, res.body).toBe(201)
    const accountId = res.json().data.tradie_id as string
    const [p] = await sql`select id, org_id from profiles where account_id = ${accountId}`
    return { accountId, orgId: p.org_id as string, ownerProfileId: p.id as string }
  }

  async function customer(o: Org, name: string, suburb: string | null = null) {
    const [row] = await sql`insert into customers (org_id, tradie_id, name, phone, suburb)
      values (${o.orgId}, ${o.accountId}, ${name}, '0400111222', ${suburb}) returning id`
    return row.id as string
  }

  async function job(o: Org, customerId: string | null, title: string, extra: {
    suburb?: string; notes?: string; status?: string; scheduledAt?: string | null; profileId?: string | null; ageMinutes?: number
  } = {}) {
    const [row] = await sql`insert into jobs (org_id, tradie_id, customer_id, title, address, suburb, notes, status,
        scheduled_at, assigned_profile_id, created_at)
      values (${o.orgId}, ${o.accountId}, ${customerId}, ${title}, '1 Test St', ${extra.suburb ?? null}, ${extra.notes ?? null},
        ${extra.status ?? 'UPCOMING'}, ${extra.scheduledAt ?? null}, ${extra.profileId ?? null},
        now() - make_interval(mins => ${extra.ageMinutes ?? 0}))
      returning id`
    return row.id as string
  }

  async function invoice(o: Org, extra: {
    customerId?: string | null; jobId?: string | null; status: string; paidCents?: number; method?: string | null; dueDaysAgo?: number
  }) {
    seq += 1
    const paid = extra.status === 'PAID'
    const [row] = await sql`insert into invoices (org_id, tradie_id, customer_id, job_id, invoice_number, sequence_number, status,
        subtotal_cents, gst_cents, total_cents, paid_cents, payment_method, paid_at, due_at)
      values (${o.orgId}, ${o.accountId}, ${extra.customerId ?? null}, ${extra.jobId ?? null}, ${`INV-B1-${seq}`}, ${1000 + seq},
        ${extra.status}, 10000, 1000, 11000, ${extra.paidCents ?? (paid ? 11000 : 0)}, ${extra.method ?? null},
        ${paid ? sql`now()` : null}, now() - make_interval(days => ${extra.dueDaysAgo ?? -14}))
      returning id, invoice_number`
    return { id: row.id as string, number: row.invoice_number as string }
  }

  async function review(o: Org, jobId: string, rating: number, reply: string | null = null) {
    const [row] = await sql`insert into reviews (org_id, tradie_id, job_id, rating, body, source, reply_body)
      values (${o.orgId}, ${o.accountId}, ${jobId}, ${rating}, 'Fine.', 'in_app', ${reply}) returning id`
    return row.id as string
  }

  async function quote(o: Org, customerId: string, jobId: string | null, ageDays: number) {
    const [row] = await sql`insert into quotes (org_id, customer_id, job_id, status, total_cents, gst_cents, created_at)
      values (${o.orgId}, ${customerId}, ${jobId}, 'sent', 110000, 10000, now() - make_interval(days => ${ageDays}))
      returning id`
    return row.id as string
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
    const tinaOrg = await register()
    const invited = await register()
    invitedAccount = invited.accountId
    const [p] = await sql`insert into profiles (org_id, account_id, role, display_name, status)
      values (${A.orgId}, ${tinaOrg.accountId}, 'tradie', 'Tina Tradie', 'active') returning id`
    tina = { accountId: tinaOrg.accountId, profileId: p.id as string }
    await sql`insert into profiles (org_id, account_id, role, display_name, status)
      values (${A.orgId}, ${invitedAccount}, 'tradie', 'Ivy Invited', 'invited')`
    await sql`insert into trade_documents (tradie_id, doc_type, status, expires_at)
      values (${tina.accountId}, 'TRADE_LICENCE', 'VERIFIED', now() + interval '30 days')`

    // Org A
    ids.sam = await customer(A, 'Sam Lee', 'Red Hill')
    ids.priya = await customer(A, 'Priya Shah')
    ids.tapJob = await job(A, ids.sam, 'Leaking tap', { suburb: 'Paddington', notes: 'Side gate code 1234', status: 'INVOICED', profileId: tina.profileId, ageMinutes: 30 })
    ids.hwJob = await job(A, ids.sam, 'Hot water', { ageMinutes: 10 })
    ids.priyaJob = await job(A, ids.priya, 'Gutter clean', { suburb: 'Ashgrove', profileId: tina.profileId })
    ids.tapInvoice = (await invoice(A, { customerId: ids.sam, jobId: ids.tapJob, status: 'SENT', paidCents: 1000 })).id
    const paid = await invoice(A, { customerId: ids.priya, jobId: ids.priyaJob, status: 'PAID', method: 'BANK_TRANSFER' })
    ids.paidInvoice = paid.id
    ids.paidNumber = paid.number
    ids.overdue = (await invoice(A, { customerId: ids.sam, status: 'OVERDUE', dueDaysAgo: 5 })).id
    ids.tapReview = await review(A, ids.tapJob, 5)
    await review(A, ids.priyaJob, 4, 'Thanks!')
    ids.jobQuote = await quote(A, ids.sam, ids.tapJob, 6)
    // Drafted 6 days ago, sent 4 days ago: the task counts from sending.
    await sql`insert into quote_events (org_id, quote_id, kind, at) values (${A.orgId}, ${ids.jobQuote}, 'sent', now() - interval '4 days')`
    ids.itemQuote = await quote(A, ids.priya, null, 1)
    await sql`insert into quote_items (org_id, quote_id, description, qty, kind, unit_price_cents, line_total_cents, gst_cents, sort_order)
      values (${A.orgId}, ${ids.itemQuote}, 'Second item', 1, 'labour', 100, 100, 9, 2),
             (${A.orgId}, ${ids.itemQuote}, 'Replace hot water unit', 1, 'labour', 100, 100, 9, 1)`

    // Org B: look-alike rows that must never leak into A
    ids.bCustomer = await customer(B, 'Other Org Customer', 'Elsewhere')
    ids.bJob = await job(B, ids.bCustomer, 'Other org job', { suburb: 'Elsewhere', notes: 'B notes' })
    await invoice(B, { customerId: ids.bCustomer, jobId: ids.bJob, status: 'PAID', method: 'CASH' })
    await review(B, ids.bJob, 1)
    await quote(B, ids.bCustomer, ids.bJob, 6)
  })

  afterAll(async () => {
    await api?.close()
    await sql?.end()
  })

  it('quotes carry customerId, the job title and suburb, else the first quote item', async () => {
    const { items } = await get(A, '/quotes')
    expect(items).toHaveLength(2)
    expect(items.find((q: { id: string }) => q.id === ids.jobQuote))
      .toMatchObject({ customerId: ids.sam, jobTitle: 'Leaking tap', suburb: 'Paddington' })
    expect(items.find((q: { id: string }) => q.id === ids.itemQuote))
      .toMatchObject({ customerId: ids.priya, jobTitle: 'Replace hot water unit', suburb: null })
  })

  it('customer history lists that customer\'s jobs with their invoice, newest first, by cursor', async () => {
    const first = await get(A, `/customers/${ids.sam}/jobs?limit=1`)
    expect(first.items).toEqual([
      { jobId: ids.hwJob, title: 'Hot water', status: 'UPCOMING', scheduledAt: null, completedAt: null, invoice: null },
    ])
    const second = await get(A, `/customers/${ids.sam}/jobs?limit=1&cursor=${first.nextCursor}`)
    expect(second.items).toEqual([expect.objectContaining({
      jobId: ids.tapJob, title: 'Leaking tap', status: 'INVOICED',
      invoice: { number: expect.stringMatching(/^INV-B1-/), status: 'SENT', totalCents: 11000, owedCents: 10000 },
    })])
    expect(second.nextCursor).toBeNull()

    // Another org's customer is not found through org A, and a foreign cursor is rejected.
    const foreign = await api.inject({ method: 'GET', url: `/internal/orgs/${A.orgId}/customers/${ids.bCustomer}/jobs`, headers })
    expect(foreign.statusCode).toBe(404)
    const badCursor = await api.inject({ method: 'GET', url: `/internal/orgs/${A.orgId}/customers/${ids.sam}/jobs?cursor=${ids.bJob}`, headers })
    expect(badCursor.statusCode).toBe(422)
  })

  it('schedule jobs carry the customer and notes; people lists every active profile with licence state', async () => {
    const [{ tz }] = await sql`select coalesce(timezone, 'Australia/Brisbane') as tz from organisations where id = ${A.orgId}`
    const [{ day }] = await sql`select to_char((now() at time zone ${tz})::date + 1, 'YYYY-MM-DD') as day`
    const assigned = await job(A, ids.sam, 'Tap service', { notes: 'Dog in yard', profileId: tina.profileId,
      scheduledAt: (await sql`select ((${day}::date + time '09:00')::timestamp at time zone ${tz}) as t`)[0].t.toISOString() })
    const loose = await job(A, ids.priya, 'Quote visit', {
      scheduledAt: (await sql`select ((${day}::date + time '11:00')::timestamp at time zone ${tz}) as t`)[0].t.toISOString() })

    const data = await get(A, `/schedule?from=${day}&to=${day}`)
    const tinaDay = data.days[0].people.find((p: { profileId: string }) => p.profileId === tina.profileId)
    expect(tinaDay.jobs).toEqual([expect.objectContaining({
      jobId: assigned, customerId: ids.sam, customerName: 'Sam Lee', customerPhone: '0400111222', notes: 'Dog in yard',
    })])
    expect(data.unassigned).toEqual([expect.objectContaining({
      jobId: loose, customerId: ids.priya, customerName: 'Priya Shah', customerPhone: '0400111222', notes: null,
    })])

    const people = new Map(data.people.map((p: { profileId: string }) => [p.profileId, p]))
    expect(people.size).toBe(2) // owner + Tina; the invited profile and other orgs' people are not listed
    expect(people.get(A.ownerProfileId)).toMatchObject({ role: 'owner', licenceStatus: 'none_on_file', licenceExpiresAt: null })
    expect(people.get(tina.profileId)).toMatchObject({ name: 'Tina Tradie', role: 'tradie', licenceStatus: 'expiring' })
    expect((people.get(tina.profileId) as { licenceExpiresAt: string }).licenceExpiresAt).toMatch(/^\d{4}-/)
    expect(JSON.stringify(data)).not.toContain('B notes')
  })

  it('overview payments name the invoice and method; tasks carry a detail line', async () => {
    const data = await get(A, '/overview')
    expect(data.recentPayments).toEqual([expect.objectContaining({
      invoiceId: ids.paidInvoice, invoiceNumber: ids.paidNumber, method: 'bank_transfer', customerName: 'Priya Shah',
    })])
    const task = (kind: string, id: string) => data.needsAttention.find((t: { kind: string; id: string }) => t.kind === kind && t.id === id)
    expect(task('invoice_overdue', ids.overdue).detail).toBe('Sam Lee owes $110.00')
    expect(task('review_reply', ids.tapReview).detail).toBe('From Sam Lee')
    expect(task('quote_stale', ids.jobQuote).detail).toBe('Sam Lee, sent 4 days ago')
    expect(JSON.stringify(data)).not.toContain('Other Org')
  })

  it('invoices name the person on the job', async () => {
    const { items } = await get(A, '/payments/invoices')
    const byId = new Map(items.map((i: { id: string }) => [i.id, i]))
    expect(byId.size).toBe(3)
    expect(byId.get(ids.tapInvoice)).toMatchObject({ profileId: tina.profileId, profileName: 'Tina Tradie' })
    expect(byId.get(ids.overdue)).toMatchObject({ profileId: null, profileName: null })
  })

  it('reviews carry the person, suburb and job; the summary has star counts and counts per person', async () => {
    const { items } = await get(A, '/reviews')
    expect(items.find((r: { id: string }) => r.id === ids.tapReview))
      .toMatchObject({ profileName: 'Tina Tradie', suburb: 'Paddington', jobTitle: 'Leaking tap' })

    const summary = await get(A, '/reviews/summary')
    expect(summary.distribution).toEqual([1, 1, 0, 0, 0]) // org B's 1-star review is not counted
    expect(summary.byProfile).toEqual([{ profileId: tina.profileId, name: 'Tina Tradie', count: 2 }])
  })
})
