import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { createServer } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { verifySignature } from '@tradiemate/contracts'
import { hashApiKey } from '../../src/services/api-key.service'

vi.mock('../../src/services/mapbox.service', () => ({
  MapboxService: { geocodeAddress: async () => ({ latitude: -27.5, longitude: 153.0 }) },
}))
vi.mock('../../src/services/pdf.service', () => ({
  generateInvoicePdf: async () => ({ pdfUrl: 'https://example.test/invoice.pdf' }),
}))
vi.mock('../../src/services/storage.service', () => ({
  StorageService: { uploadSignature: async () => 'https://example.test/signature.png' },
}))
vi.mock('../../src/services/notification.service', () => ({
  NotificationService: { notifyTradie: vi.fn() },
}))

const fixtureUrl = process.env.C1_TEST_DATABASE_URL

describe.skipIf(!fixtureUrl)('phase 3 pricing, CAS, partner foundation', () => {
  let api: FastifyInstance
  let sql: ReturnType<typeof postgres>

  beforeAll(async () => {
    const url = new URL(fixtureUrl!)
    if (url.hostname !== '127.0.0.1' || url.username !== 'c1_test' || process.env.DATABASE_URL !== fixtureUrl) {
      throw new Error('Use the disposable loopback database with role c1_test.')
    }
    sql = postgres(fixtureUrl!, { max: 4 })
    const { buildApp } = await import('../../src/app')
    api = await buildApp()
  })

  afterAll(async () => {
    await api?.close()
    await sql?.end()
  })

  async function actor() {
    const result = await api.inject({
      method: 'POST', url: '/auth/email/register',
      payload: {
        email: `phase3-${randomUUID()}@example.test`,
        password: 'LocalPhaseThreeFixture!',
        first_name: 'Phase', last_name: 'Three', trade_type: 'OTHER',
      },
    })
    expect(result.statusCode).toBe(201)
    const { tradie_id: accountId, access_token: token } = result.json().data
    await sql`update tradies set is_onboarded = true where id = ${accountId}`
    const [profile] = await sql`select id, org_id from profiles where account_id = ${accountId}`
    return {
      id: accountId as string,
      orgId: profile.org_id as string,
      profileId: profile.id as string,
      auth: { authorization: `Bearer ${token}` },
    }
  }

  it('matches GST totals for sync and POST /invoices with gst_registered true/false', async () => {
    const account = await actor()
    for (const gstRegistered of [true, false]) {
      await sql`update organisations set gst_registered = ${gstRegistered} where id = ${account.orgId}`
      const [customer] = await sql`insert into customers (org_id, tradie_id, name, phone)
        values (${account.orgId}, ${account.id}, 'GST Contact', ${`0400${Math.floor(Math.random() * 1e6)}`}) returning id`
      const [jobA] = await sql`insert into jobs (org_id, tradie_id, customer_id, title, address, status)
        values (${account.orgId}, ${account.id}, ${customer.id}, 'Online job', '1 Test St', 'COMPLETED') returning id`
      const [jobB] = await sql`insert into jobs (org_id, tradie_id, customer_id, title, address, status)
        values (${account.orgId}, ${account.id}, ${customer.id}, 'Sync job', '1 Test St', 'COMPLETED') returning id`

      const items = [{ description: 'Labour', quantity: 1, unitPriceCents: 10_000 }]
      const online = await api.inject({
        method: 'POST', url: '/invoices',
        headers: { ...account.auth, 'idempotency-key': randomUUID() },
        payload: { jobId: jobA.id, customerId: customer.id, items },
      })
      expect(online.statusCode).toBe(201)
      const onlineInvoice = online.json().data

      const offlineId = randomUUID()
      const sync = await api.inject({
        method: 'POST', url: '/sync',
        headers: account.auth,
        payload: {
          orgId: account.orgId,
          profileId: account.profileId,
          queue: [{
            action: 'CREATE_INVOICE',
            idempotencyKey: randomUUID(),
            payload: { jobId: jobB.id, customerId: customer.id, invoiceId: offlineId, items },
          }],
        },
      })
      expect(sync.statusCode).toBeLessThan(300)
      const [syncInvoice] = await sql`select * from invoices where id = ${offlineId}`

      const expectedGst = gstRegistered ? 1000 : 0
      const expectedTotal = 10_000 + expectedGst
      expect(onlineInvoice.gstCents).toBe(expectedGst)
      expect(onlineInvoice.totalCents).toBe(expectedTotal)
      expect(onlineInvoice.gstRegisteredAtIssue).toBe(gstRegistered)
      expect(syncInvoice.gst_cents).toBe(expectedGst)
      expect(syncInvoice.total_cents).toBe(expectedTotal)
      expect(syncInvoice.gst_registered_at_issue).toBe(gstRegistered)
    }
  })

  it('returns 409 when concurrent status transitions race', async () => {
    const account = await actor()
    const [job] = await sql`insert into jobs (org_id, tradie_id, title, address, status, version)
      values (${account.orgId}, ${account.id}, 'Race job', '1 Test St', 'IN_PROGRESS', 1) returning id, version`

    const [a, b] = await Promise.all([
      api.inject({
        method: 'PATCH', url: `/jobs/${job.id}/status`,
        headers: account.auth,
        payload: { status: 'COMPLETED', expectedVersion: 1 },
      }),
      api.inject({
        method: 'PATCH', url: `/jobs/${job.id}/status`,
        headers: account.auth,
        payload: { status: 'COMPLETED', expectedVersion: 1 },
      }),
    ])

    const codes = [a.statusCode, b.statusCode].sort()
    expect(codes).toEqual([200, 409])
    const loser = a.statusCode === 409 ? a : b
    expect(loser.json().error.code).toBe('JOB_VERSION_CONFLICT')
    const [final] = await sql`select status, version from jobs where id = ${job.id}`
    expect(final.status).toBe('COMPLETED')
    expect(final.version).toBe(2)
  })

  it('enforces partner scopes, revocation, and webhook HMAC delivery', async () => {
    const account = await actor()
    const pubRaw = `pk_live_${randomUUID().replace(/-/g, '')}`
    const secRaw = `sk_live_${randomUUID().replace(/-/g, '')}`
    await sql`insert into api_keys (org_id, name, key_prefix, key_hash, key_type, scopes)
      values
      (${account.orgId}, 'pub', ${pubRaw.slice(0, 16)}, ${hashApiKey(pubRaw)}, 'publishable', ${sql`ARRAY['leads:write']`}),
      (${account.orgId}, 'sec', ${secRaw.slice(0, 16)}, ${hashApiKey(secRaw)}, 'secret', ${sql`ARRAY['jobs:read','leads:write']`})`

    const leadOk = await api.inject({
      method: 'POST', url: '/api/v1/partner/leads',
      headers: { authorization: `Bearer ${pubRaw}` },
      payload: { name: 'Partner Lead', phone: '0400111222', address: '9 Partner St', message: 'Need a quote' },
    })
    expect(leadOk.statusCode).toBe(201)
    expect(leadOk.json().data.jobId).toBeTruthy()
    expect(leadOk.json().success).toBeUndefined()

    const denied = await api.inject({
      method: 'GET', url: `/api/v1/partner/jobs/${leadOk.json().data.jobId}`,
      headers: { authorization: `Bearer ${pubRaw}` },
    })
    expect(denied.statusCode).toBe(403)
    expect(denied.json().error.code).toBe('SCOPE_DENIED')

    const allowed = await api.inject({
      method: 'GET', url: `/api/v1/partner/jobs/${leadOk.json().data.jobId}`,
      headers: { authorization: `Bearer ${secRaw}` },
    })
    expect(allowed.statusCode).toBe(200)
    expect(allowed.json().data.id).toBe(leadOk.json().data.jobId)

    await sql`update api_keys set revoked_at = now() where key_prefix = ${pubRaw.slice(0, 16)}`
    const revoked = await api.inject({
      method: 'POST', url: '/api/v1/partner/leads',
      headers: { authorization: `Bearer ${pubRaw}` },
      payload: { name: 'Nope', phone: '0400111333' },
    })
    expect(revoked.statusCode).toBe(401)
    expect(revoked.json().error.code).toBe('API_KEY_REVOKED')

    let received: { body: string; signature: string | null } | null = null
    const server = createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => {
        received = {
          body: Buffer.concat(chunks).toString('utf8'),
          signature: (req.headers['x-tradiemate-signature'] as string) ?? null,
        }
        res.writeHead(200)
        res.end('ok')
      })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('no port')
    const hookUrl = `http://127.0.0.1:${address.port}/hook`
    const secret = 'whsec_partner_test_secret_value'
    const [endpoint] = await sql`insert into webhook_endpoints (org_id, url, secret, subscribed_events)
      values (${account.orgId}, ${hookUrl}, ${secret}, ${sql`ARRAY['job.completed']`}) returning id`

    const [job] = await sql`insert into jobs (org_id, tradie_id, title, address, status, version)
      values (${account.orgId}, ${account.id}, 'Webhook job', '1 Test St', 'IN_PROGRESS', 1) returning id`

    const completed = await api.inject({
      method: 'PATCH', url: `/jobs/${job.id}/status`,
      headers: account.auth,
      payload: { status: 'COMPLETED' },
    })
    expect(completed.statusCode).toBe(200)

    const { PartnerWebhookService } = await import('../../src/services/partner-webhook.service')
    const summary = await PartnerWebhookService.dispatchPending(10)
    expect(summary.sent).toBeGreaterThanOrEqual(1)
    expect(received).toBeTruthy()
    expect(verifySignature(received!.body, received!.signature ?? undefined, secret)).toBe(true)
    expect(JSON.parse(received!.body).type).toBe('job.completed')
    await sql`delete from webhook_deliveries where endpoint_id = ${endpoint.id}`
    await sql`delete from webhook_endpoints where id = ${endpoint.id}`
    await new Promise<void>((resolve, reject) => server.close((err) => err ? reject(err) : resolve()))
  })
})
