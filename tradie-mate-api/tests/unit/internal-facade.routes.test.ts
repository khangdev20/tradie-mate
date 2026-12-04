import { beforeEach, describe, expect, it, vi } from 'vitest'
import Fastify from 'fastify'

const { TOKEN } = vi.hoisted(() => ({ TOKEN: 't'.repeat(40) }))
const ORG = '00000000-0000-4000-8000-0000000000a1'
const CUSTOMER = '00000000-0000-4000-8000-0000000000c1'
const PROFILE = '00000000-0000-4000-8000-0000000000b1'
const ACCOUNT = '00000000-0000-4000-8000-0000000000d1'

const facade = vi.hoisted(() => ({
  panelContext: vi.fn(),
  listCustomers: vi.fn(),
  getCustomer: vi.fn(),
  listCustomerJobs: vi.fn(),
  updateCustomerNotes: vi.fn(),
  assignJob: vi.fn(),
  nudgeQuotes: vi.fn(),
  replyToReview: vi.fn(),
  remindInvoice: vi.fn(),
}))
const idem = vi.hoisted(() => ({ hit: false as boolean, response: undefined as unknown }))
const audit = vi.hoisted(() => ({ write: vi.fn() }))

vi.mock('../../src/config/env', () => ({ env: { INTERNAL_SERVICE_TOKEN: TOKEN, INTERNAL_SERVICE_TOKEN_NEXT: undefined, INTERNAL_IP_ALLOWLIST: '' } }))
vi.mock('../../src/config/auth', () => ({ auth: {} }))
vi.mock('../../src/middleware/auth.middleware', () => ({ findAuthAccount: vi.fn(), sendProfileError: vi.fn() }))
vi.mock('../../src/services/session-profile.service', () => ({ resolveSessionProfile: vi.fn(), SessionProfileError: class extends Error {} }))
vi.mock('../../src/services/outbox.service', () => ({ OutboxService: { resolveOrgEntitlements: vi.fn() } }))
vi.mock('../../src/services/job-from-enquiry.service', () => ({ JobFromEnquiryService: {} }))
vi.mock('../../src/services/sms.service', () => ({ sendTransactionalSms: vi.fn() }))
vi.mock('../../src/services/internal-payment.service', () => ({ InternalPaymentService: {} }))
vi.mock('../../src/services/internal-facade.service', () => ({ InternalFacadeService: facade }))
vi.mock('../../src/services/internal-org.service', () => ({
  InternalOrgService: {
    requireActiveOrg: vi.fn(async (orgId: string) => {
      if (orgId !== ORG) {
        const { AppError } = await import('../../src/utils/errors')
        throw new AppError('Organisation not found.', 404, 'ORG_NOT_FOUND')
      }
      return { orgId: ORG, ownerId: ACCOUNT, name: 'Dave Plumbing', timezone: 'Australia/Brisbane', isActive: true }
    }),
  },
}))
vi.mock('../../src/services/internal-audit.service', () => ({
  InternalAuditService: audit,
  InternalIdempotency: {
    hashRequest: () => 'hash',
    begin: vi.fn(async () => (idem.hit ? { hit: true, response: idem.response } : { hit: false })),
    complete: vi.fn(),
    fail: vi.fn(),
  },
}))

import { internalRoutes } from '../../src/routes/internal'
import { AppError } from '../../src/utils/errors'

async function build() {
  const app = Fastify()
  app.setErrorHandler((error, _req, reply) => {
    const e = error as AppError & { statusCode?: number }
    reply.status(e.statusCode ?? 500).send({ success: false, error: { code: (e as AppError).code, message: e.message, details: (e as AppError).details } })
  })
  await app.register(internalRoutes, { prefix: '/internal' })
  return app
}

const auth = { authorization: `Bearer ${TOKEN}` }

beforeEach(() => {
  vi.clearAllMocks()
  idem.hit = false
})

describe('internal facade routes', () => {
  it('rejects requests without the service token', async () => {
    const app = await build()
    const res = await app.inject({ method: 'GET', url: `/internal/orgs/${ORG}/customers` })
    expect(res.statusCode).toBe(401)
  })

  it('404s for an unknown org without touching the service (cross-org safe)', async () => {
    const app = await build()
    const res = await app.inject({ method: 'GET', url: `/internal/orgs/${CUSTOMER}/customers`, headers: auth })
    expect(res.statusCode).toBe(404)
    expect(facade.listCustomers).not.toHaveBeenCalled()
  })

  it('lists customers with the default page size and wraps in { success, data }', async () => {
    facade.listCustomers.mockResolvedValue({ items: [], nextCursor: null })
    const app = await build()
    const res = await app.inject({ method: 'GET', url: `/internal/orgs/${ORG}/customers`, headers: auth })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ success: true, data: { items: [], nextCursor: null } })
    expect(facade.listCustomers.mock.calls[0]![1]).toEqual({ limit: 25 })
  })

  it('lists a customer\'s job history with the default page size (ADR-0042 B1)', async () => {
    const item = {
      jobId: '00000000-0000-4000-8000-0000000000e1', title: 'Leaking tap', status: 'INVOICED',
      scheduledAt: null, completedAt: '2026-12-01T00:00:00.000Z',
      invoice: { number: 'INV-1', status: 'SENT', totalCents: 11000, owedCents: 11000 },
    }
    facade.listCustomerJobs.mockResolvedValue({ items: [item], nextCursor: null })
    const app = await build()
    const res = await app.inject({ method: 'GET', url: `/internal/orgs/${ORG}/customers/${CUSTOMER}/jobs`, headers: auth })
    expect(res.statusCode, res.body).toBe(200)
    expect(res.json()).toEqual({ success: true, data: { items: [item], nextCursor: null } })
    expect(facade.listCustomerJobs.mock.calls[0]!.slice(1)).toEqual([CUSTOMER, { limit: 25 }])

    expect((await app.inject({ method: 'GET', url: `/internal/orgs/${ORG}/customers/nope/jobs`, headers: auth })).statusCode).toBe(422)
    expect((await app.inject({ method: 'GET', url: `/internal/orgs/${CUSTOMER}/customers/${CUSTOMER}/jobs`, headers: auth })).statusCode).toBe(404)
    expect(facade.listCustomerJobs).toHaveBeenCalledTimes(1)
  })

  it('passes the owing filter for customers (ADR-0042 B2)', async () => {
    facade.listCustomers.mockResolvedValue({ items: [], nextCursor: null })
    const app = await build()
    const res = await app.inject({ method: 'GET', url: `/internal/orgs/${ORG}/customers?owing=true`, headers: auth })
    expect(res.statusCode, res.body).toBe(200)
    expect(facade.listCustomers.mock.calls[0]![1]).toEqual({ limit: 25, owing: true })
    expect((await app.inject({ method: 'GET', url: `/internal/orgs/${ORG}/customers?owing=maybe`, headers: auth })).statusCode).toBe(422)
  })

  it('422s an out-of-range limit', async () => {
    const app = await build()
    const res = await app.inject({ method: 'GET', url: `/internal/orgs/${ORG}/customers?limit=500`, headers: auth })
    expect(res.statusCode).toBe(422)
  })

  it('serves panel-context for an account', async () => {
    facade.panelContext.mockResolvedValue({
      profiles: [{ id: PROFILE, orgId: ORG, orgName: 'Dave Plumbing', role: 'owner', displayName: 'Dave' }],
      orgName: 'Dave Plumbing',
    })
    const app = await build()
    const res = await app.inject({ method: 'GET', url: `/internal/accounts/${ACCOUNT}/panel-context?profileId=${PROFILE}`, headers: auth })
    expect(res.statusCode).toBe(200)
    expect(res.json().data.orgName).toBe('Dave Plumbing')
    expect(facade.panelContext).toHaveBeenCalledWith(ACCOUNT, PROFILE)
  })

  it('requires Idempotency-Key on writes', async () => {
    const app = await build()
    const res = await app.inject({
      method: 'PUT', url: `/internal/orgs/${ORG}/customers/${CUSTOMER}/notes`, headers: auth, payload: { notes: 'hi' },
    })
    expect(res.statusCode).toBe(422)
    expect(facade.updateCustomerNotes).not.toHaveBeenCalled()
  })

  it('writes notes, records audit without note text, and replays idempotently', async () => {
    facade.updateCustomerNotes.mockResolvedValue({ ok: true })
    const app = await build()
    const req = {
      method: 'PUT' as const, url: `/internal/orgs/${ORG}/customers/${CUSTOMER}/notes`,
      headers: { ...auth, 'idempotency-key': 'k1' }, payload: { notes: 'gate code 1234' },
    }
    const first = await app.inject(req)
    expect(first.statusCode).toBe(200)
    expect(audit.write).toHaveBeenCalledTimes(1)
    const entry = audit.write.mock.calls[0]![0]
    expect(entry).toMatchObject({ orgId: ORG, action: 'customer.notes_updated', entityId: CUSTOMER })
    expect(JSON.stringify(entry)).not.toContain('gate code')

    idem.hit = true
    idem.response = { ok: true }
    const replay = await app.inject(req)
    expect(replay.statusCode).toBe(200)
    expect(facade.updateCustomerNotes).toHaveBeenCalledTimes(1)
    expect(audit.write).toHaveBeenCalledTimes(1)
  })

  it('surfaces a 409 docs block from job assignment', async () => {
    facade.assignJob.mockRejectedValue(new AppError('Expired docs', 409, 'DOCS_EXPIRED', { code: 'DOCS_EXPIRED' }))
    const app = await build()
    const res = await app.inject({
      method: 'PUT', url: `/internal/orgs/${ORG}/jobs/${CUSTOMER}/assignment`,
      headers: { ...auth, 'idempotency-key': 'k2' }, payload: { profileId: PROFILE, day: '2026-12-03' },
    })
    expect(res.statusCode).toBe(409)
    expect(res.json().error.code).toBe('DOCS_EXPIRED')
    expect(audit.write).not.toHaveBeenCalled()
  })

  it('nudges quotes and returns the count', async () => {
    facade.nudgeQuotes.mockResolvedValue({ nudged: 2 })
    const app = await build()
    const res = await app.inject({
      method: 'POST', url: `/internal/orgs/${ORG}/quotes/nudge`, headers: { ...auth, 'idempotency-key': 'k3' },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().data).toEqual({ nudged: 2 })
  })

  it('validates review reply and invoice remind inputs', async () => {
    const app = await build()
    const bad = await app.inject({
      method: 'PUT', url: `/internal/orgs/${ORG}/reviews/${CUSTOMER}/reply`,
      headers: { ...auth, 'idempotency-key': 'k4' }, payload: { reply: '' },
    })
    expect(bad.statusCode).toBe(422)

    facade.remindInvoice.mockResolvedValue({ messageId: 'sms_1', invoiceNumber: 'INV-1' })
    const ok = await app.inject({
      method: 'POST', url: `/internal/orgs/${ORG}/payments/invoices/${CUSTOMER}/remind`,
      headers: { ...auth, 'idempotency-key': 'k5' },
    })
    expect(ok.statusCode).toBe(200)
    expect(ok.json().data).toEqual({ messageId: 'sms_1' })
  })
})
