import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * ADR-0042 step B0: Core defects D6 (nudge count), D9 (review customer name), D13 (idempotency in progress).
 * Runs only against the disposable loopback database (role c1_test).
 */
const sms = vi.hoisted(() => ({ send: vi.fn() }))
vi.mock('../../src/services/sms.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/services/sms.service')>()),
  sendTransactionalSms: sms.send,
}))

const fixtureUrl = process.env.C1_TEST_DATABASE_URL

describe.skipIf(!fixtureUrl)('ADR-0042 B0 Core defects', () => {
  let api: FastifyInstance
  let sql: ReturnType<typeof postgres>
  let headers: Record<string, string>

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
  })

  afterAll(async () => {
    await api?.close()
    await sql?.end()
  })

  beforeEach(() => {
    sms.send.mockReset()
    sms.send.mockImplementation(async () => ({ messageId: `SM${randomUUID().replace(/-/g, '')}` }))
  })

  async function org() {
    const registered = await api.inject({
      method: 'POST', url: '/auth/email/register',
      payload: { email: `b0-${randomUUID()}@example.test`, password: 'LocalB0Fixture123!',
        first_name: 'Bee', last_name: 'Zero', trade_type: 'OTHER' },
    })
    expect(registered.statusCode, registered.body).toBe(201)
    const accountId = registered.json().data.tradie_id as string
    const [profile] = await sql`select org_id from profiles where account_id = ${accountId}`
    return { accountId, orgId: profile.org_id as string }
  }

  async function customerAndJob(o: { accountId: string; orgId: string }, name: string) {
    const [customer] = await sql`insert into customers (org_id, tradie_id, name, phone)
      values (${o.orgId}, ${o.accountId}, ${name}, '0400111222') returning id`
    const [job] = await sql`insert into jobs (org_id, tradie_id, customer_id, title, address)
      values (${o.orgId}, ${o.accountId}, ${customer.id}, 'Leaking tap', '1 Test St') returning id`
    return { customerId: customer.id as string, jobId: job.id as string }
  }

  async function quote(orgId: string, customerId: string, status: string, ageDays: number, validUntil: string | null = null) {
    const [row] = await sql`insert into quotes (org_id, customer_id, status, total_cents, gst_cents, valid_until, created_at)
      values (${orgId}, ${customerId}, ${status}, 110000, 10000, ${validUntil}, now() - make_interval(days => ${ageDays}))
      returning id`
    return row.id as string
  }

  it('D9: a review stored without customer_id shows the job customer name', async () => {
    const o = await org()
    const { jobId } = await customerAndJob(o, 'Priya Shah')
    await sql`insert into reviews (org_id, tradie_id, job_id, rating, body, source)
      values (${o.orgId}, ${o.accountId}, ${jobId}, 5, 'Quick and tidy.', 'in_app')`

    const res = await api.inject({ method: 'GET', url: `/internal/orgs/${o.orgId}/reviews`, headers })
    expect(res.statusCode, res.body).toBe(200)
    expect(res.json().data.items).toEqual([expect.objectContaining({ customerName: 'Priya Shah' })])
  })

  it('D6: the quotes summary counts exactly the quotes a nudge would text', async () => {
    const o = await org()
    const { customerId } = await customerAndJob(o, 'Sam Lee')
    const eligible = await quote(o.orgId, customerId, 'sent', 4)
    const recentlyNudged = await quote(o.orgId, customerId, 'sent', 5)
    await quote(o.orgId, customerId, 'sent', 1) // too new
    await quote(o.orgId, customerId, 'accepted', 6) // answered
    await quote(o.orgId, customerId, 'sent', 6, '2020-01-01') // no longer valid
    await sql`insert into audit_log (id, org_id, action, entity, entity_id, request_id, source, at)
      values (${randomUUID()}, ${o.orgId}, 'quote.nudged', 'quote', ${recentlyNudged}, 'fixture', 'panel', now() - interval '1 day')`

    const summary = await api.inject({ method: 'GET', url: `/internal/orgs/${o.orgId}/quotes/summary`, headers })
    expect(summary.statusCode, summary.body).toBe(200)
    expect(summary.json().data.nudgeEligibleCount).toBe(1)

    const nudge = await api.inject({
      method: 'POST', url: `/internal/orgs/${o.orgId}/quotes/nudge`,
      headers: { ...headers, 'idempotency-key': randomUUID() },
    })
    expect(nudge.statusCode, nudge.body).toBe(200)
    expect(nudge.json().data.nudged).toBe(1)
    const [audited] = await sql`select entity_id from audit_log where org_id = ${o.orgId} and action = 'quote.nudged' and request_id <> 'fixture'`
    expect(audited.entity_id).toBe(eligible)
  })

  describe('D13: a key that is still processing', () => {
    async function seedKey(orgId: string, key: string, status: 'processing' | 'failed', ageSeconds: number) {
      await sql`insert into idempotency_keys (org_id, scope, key, request_hash, status, created_at, expires_at)
        values (${orgId}, ${`internal.quotes.nudge:${orgId}`}, ${key}, 'fixture', ${status},
          now() - make_interval(secs => ${ageSeconds}), now() + interval '1 day')`
    }
    const nudge = (orgId: string, key: string) => api.inject({
      method: 'POST', url: `/internal/orgs/${orgId}/quotes/nudge`, headers: { ...headers, 'idempotency-key': key },
    })

    it('returns 409 and does not run the side effect again', async () => {
      const o = await org()
      const { customerId } = await customerAndJob(o, 'Alex Kim')
      await quote(o.orgId, customerId, 'sent', 4)
      const key = randomUUID()
      await seedKey(o.orgId, key, 'processing', 5)

      const res = await nudge(o.orgId, key)
      expect(res.statusCode, res.body).toBe(409)
      expect(res.json().error.code).toBe('IDEMPOTENCY_IN_PROGRESS')
      expect(sms.send).not.toHaveBeenCalled()
    })

    it('lets a retry run once the processing key is stale (over 60 s)', async () => {
      const o = await org()
      const { customerId } = await customerAndJob(o, 'Jo Park')
      await quote(o.orgId, customerId, 'sent', 4)
      const key = randomUUID()
      await seedKey(o.orgId, key, 'processing', 61)

      const res = await nudge(o.orgId, key)
      expect(res.statusCode, res.body).toBe(200)
      expect(res.json().data.nudged).toBe(1)
      const [row] = await sql`select status from idempotency_keys where key = ${key}`
      expect(row.status).toBe('completed')
    })

    it('lets a retry run after a failure and then replays the stored result', async () => {
      const o = await org()
      const { customerId } = await customerAndJob(o, 'Lee Wu')
      await quote(o.orgId, customerId, 'sent', 4)
      const key = randomUUID()
      await seedKey(o.orgId, key, 'failed', 5)

      const first = await nudge(o.orgId, key)
      expect(first.statusCode, first.body).toBe(200)
      const replay = await nudge(o.orgId, key)
      expect(replay.statusCode, replay.body).toBe(200)
      expect(replay.json().data).toEqual(first.json().data)
      expect(sms.send).toHaveBeenCalledTimes(1)
      const [row] = await sql`select status from idempotency_keys where key = ${key}`
      expect(row.status).toBe('completed')
    })

    it('two concurrent first requests with the same key text once', async () => {
      const o = await org()
      const { customerId } = await customerAndJob(o, 'Kai Ito')
      await quote(o.orgId, customerId, 'sent', 4)
      let release: () => void = () => {}
      const gate = new Promise<void>((resolve) => { release = resolve })
      sms.send.mockImplementationOnce(async () => { await gate; return { messageId: 'SM-first' } })
      const key = randomUUID()

      const first = nudge(o.orgId, key)
      await vi.waitFor(() => expect(sms.send).toHaveBeenCalledTimes(1))
      const second = await nudge(o.orgId, key)
      release()
      expect(second.statusCode, second.body).toBe(409)
      expect((await first).statusCode).toBe(200)
      expect(sms.send).toHaveBeenCalledTimes(1)
    })
  })
})
