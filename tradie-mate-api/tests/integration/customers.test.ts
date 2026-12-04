import Fastify from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FastifyRequest, FastifyReply } from 'fastify'

const { runQuery } = vi.hoisted(() => ({ runQuery: vi.fn() }))
const tradieId = '11111111-1111-4111-8111-111111111111'
const customerId = '22222222-2222-4222-8222-222222222222'
const otherTradieId = '33333333-3333-4333-8333-333333333333'
const headers = { authorization: 'Bearer customer-test' }

vi.mock('../../src/config/db', async () => {
  const { drizzle } = await import('drizzle-orm/pg-proxy')
  return { db: drizzle(runQuery) }
})

vi.mock('../../src/middleware/auth.middleware', () => ({
  requireAuth: async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.headers.authorization !== headers.authorization) return reply.code(401).send()
    request.tradie = { id: tradieId } as FastifyRequest['tradie']
    request.authProfileContext = { accountId: tradieId, orgId: tradieId, profileId: tradieId, role: 'owner' }
  },
}))

import { customerRoutes } from '../../src/routes/customers'
import { setupErrorHandler } from '../../src/utils/errors'

describe('customer routes', () => {
  const app = Fastify()
  const path = '/customers'
  const detailPath = `${path}/${customerId}`

  beforeAll(async () => {
    setupErrorHandler(app)
    await app.register(customerRoutes, { prefix: path })
    await app.ready()
  })

  beforeEach(() => {
    runQuery.mockReset().mockResolvedValue({ rows: [] })
  })

  afterAll(() => app.close())

  it.each([
    { method: 'GET', url: path },
    { method: 'GET', url: detailPath },
    { method: 'PATCH', url: detailPath, payload: { notes: 'Updated' } },
    { method: 'POST', url: path, payload: { name: 'Alex', phone: '0400111222' } },
  ] as const)('requires authentication for $method $url', async (request) => {
    const response = await app.inject(request)

    expect(response.statusCode).toBe(401)
    expect(runQuery).not.toHaveBeenCalled()
  })

  it.each([
    ['on_app', '<>'],
    ['not_invited', '='],
  ])('scopes list search and the %s filter to the authenticated tradie', async (filter, operator) => {
    const response = await app.inject({ method: 'GET', url: `${path}?search=Alex&filter=${filter}`, headers })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      success: true,
      data: { customers: [], meta: { limit: 25, nextCursor: null } },
    })
    const [query, params] = runQuery.mock.calls[0]
    expect(query).toContain('"customers"."org_id" = $1 and ("customers"."name" ilike $2 or "customers"."phone" ilike $3 or "customers"."suburb" ilike $4)')
    expect(query).toContain(`"customers"."source" ${operator} $5`)
    expect(query).toContain('order by "customers"."created_at" desc, "customers"."id" desc')
    expect(params).toEqual([tradieId, '%Alex%', '%Alex%', '%Alex%', 'MANUAL', 25])
  })

  it('loads a customer and job history with independent tenancy checks', async () => {
    const date = '2026-11-28T00:00:00.000Z'
    runQuery.mockResolvedValueOnce({
      rows: [[customerId, tradieId, 'Alex', '0400111222', null, null, 'Paddington', 'QLD', '4064', null, 0, 0, null, 'MANUAL', date, date]],
    })

    const response = await app.inject({ method: 'GET', url: detailPath, headers })

    expect(response.statusCode).toBe(200)
    expect(response.json().data).toMatchObject({ id: customerId, name: 'Alex', jobs: [] })
    const [customerQuery, jobQuery] = runQuery.mock.calls
    expect(customerQuery[0]).toContain('"customers"."id" = $1 and "customers"."org_id" = $2')
    expect(customerQuery[1]).toEqual([customerId, tradieId, 1])
    expect(jobQuery[0]).toContain('"jobs"."customer_id" = $1 and "jobs"."org_id" = $2')
    expect(jobQuery[1]).toEqual([customerId, tradieId])
  })

  it('returns 404 before loading jobs if the tradie does not own the customer', async () => {
    const response = await app.inject({ method: 'GET', url: detailPath, headers })

    expect(response.statusCode).toBe(404)
    expect(response.json().error.code).toBe('CUSTOMER_NOT_FOUND')
    expect(runQuery).toHaveBeenCalledTimes(1)
  })

  it('updates editable fields only within the authenticated tradie and returns 404 if no row matches', async () => {
    const response = await app.inject({
      method: 'PATCH', url: detailPath, headers, payload: { notes: null, tradieId: otherTradieId, source: 'MANUAL' },
    })

    expect(response.statusCode).toBe(404)
    expect(response.json().error.code).toBe('CUSTOMER_NOT_FOUND')
    const [query, params] = runQuery.mock.calls[0]
    expect(query).toContain('set "notes" = $1, "updated_at" = $2 where ("customers"."id" = $3 and "customers"."org_id" = $4)')
    expect(params).toEqual([null, expect.any(String), customerId, tradieId])
  })

  it('requires name and phone, then creates the customer with the authenticated tradie ID', async () => {
    const invalid = await app.inject({ method: 'POST', url: path, headers, payload: { name: 'Alex' } })

    expect(invalid.statusCode).toBe(400)
    expect(runQuery).not.toHaveBeenCalled()

    const date = '2026-11-28T00:00:00.000Z'
    runQuery.mockResolvedValueOnce({
      rows: [[customerId, tradieId, 'Alex', '0400111222', null, null, null, null, null, null, 0, 0, null, 'MANUAL', date, date]],
    })
    const response = await app.inject({
      method: 'POST', url: path, headers, payload: { name: ' Alex ', phone: '0400111222', tradieId: otherTradieId },
    })

    expect(response.statusCode).toBe(201)
    expect(response.json().data).toMatchObject({ id: customerId, name: 'Alex', tradieId })
    const [query, params] = runQuery.mock.calls[0]
    expect(query).toContain('insert into "customers"')
    expect(params).toEqual([tradieId, 'Alex', '0400111222', tradieId])
  })
})
