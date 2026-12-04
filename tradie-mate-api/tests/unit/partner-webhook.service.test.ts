import { createServer } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { verifySignature } from '@tradiemate/contracts'

const state = vi.hoisted(() => ({
  endpoints: [] as any[],
  deliveries: [] as any[],
}))

vi.mock('../../src/config/db', () => {
  const chainSelectFrom = (table: any) => {
    if (table?.name === 'webhook_endpoints' || table === 'endpoints') {
      return {
        where: async () => state.endpoints,
      }
    }
    return {
      innerJoin: () => ({
        where: () => ({
          orderBy: () => ({
            limit: () => ({
              for: async () => state.deliveries
                .filter((d) => d.status === 'pending')
                .map((delivery) => ({
                  delivery,
                  endpoint: state.endpoints.find((e) => e.id === delivery.endpointId),
                })),
            }),
          }),
        }),
      }),
    }
  }

  const api: any = {
    transaction: async (fn: (tx: any) => unknown) => fn(api),
    select: () => ({ from: chainSelectFrom }),
    insert: () => ({
      values: (value: any) => ({
        onConflictDoNothing: () => ({
          returning: async () => {
            const row = {
              id: 'delivery-1',
              attemptCount: 0,
              status: 'pending',
              ...value,
            }
            state.deliveries.push(row)
            return [{ id: row.id }]
          },
        }),
      }),
    }),
    update: () => ({
      set: (patch: Record<string, unknown>) => ({
        where: async () => {
          Object.assign(state.deliveries[0], patch)
          return { returning: async () => [{ id: state.deliveries[0].id }] }
        },
      }),
    }),
  }

  // drizzle update().set().where().returning()
  api.update = () => ({
    set: (patch: Record<string, unknown>) => ({
      where: () => ({
        returning: async () => {
          Object.assign(state.deliveries[0], patch)
          return [{ id: state.deliveries[0].id }]
        },
      }),
    }),
  })

  return { db: api }
})

vi.mock('../../src/db/schema/partner', () => ({
  webhookEndpoints: { name: 'webhook_endpoints', id: 'id', orgId: 'orgId', isActive: 'isActive', revokedAt: 'revokedAt' },
  webhookDeliveries: {
    name: 'webhook_deliveries',
    id: 'id',
    orgId: 'orgId',
    endpointId: 'endpointId',
    eventId: 'eventId',
    eventType: 'eventType',
    payload: 'payload',
    status: 'status',
    attemptCount: 'attemptCount',
    nextAttemptAt: 'nextAttemptAt',
    leaseId: 'leaseId',
    leaseUntil: 'leaseUntil',
    createdAt: 'createdAt',
  },
}))

import { PartnerWebhookService } from '../../src/services/partner-webhook.service'
import { db } from '../../src/config/db'

describe('PartnerWebhookService', () => {
  let received: { body: string; signature: string | null } | null = null
  let server: ReturnType<typeof createServer>
  let url: string
  let failOnce = false

  beforeAll(async () => {
    server = createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8')
        received = { body, signature: req.headers['x-tradiemate-signature'] as string | null }
        if (failOnce) {
          failOnce = false
          res.writeHead(500)
          res.end('nope')
          return
        }
        res.writeHead(200)
        res.end('ok')
      })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('no port')
    url = `http://127.0.0.1:${address.port}/hook`
  })

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((err) => err ? reject(err) : resolve()))
  })

  it('signs deliveries with HMAC-SHA256 and retries after receiver failure', async () => {
    state.deliveries.length = 0
    state.endpoints.length = 0
    received = null
    const secret = 'partner-webhook-secret-for-tests'
    const orgId = '33333333-3333-3333-3333-333333333333'
    state.endpoints.push({
      id: '44444444-4444-4444-4444-444444444444',
      orgId,
      url,
      secret,
      subscribedEvents: ['job.completed'],
      isActive: true,
      revokedAt: null,
    })

    await PartnerWebhookService.enqueue(db as any, {
      orgId,
      type: 'job.completed',
      data: { jobId: '55555555-5555-5555-5555-555555555555' },
      eventId: '55555555-5555-5555-5555-555555555555',
    })

    failOnce = true
    const first = await PartnerWebhookService.dispatchPending(5)
    expect(first.failed).toBe(1)
    expect(state.deliveries[0].status).toBe('pending')

    const second = await PartnerWebhookService.dispatchPending(5)
    expect(second.sent).toBe(1)
    expect(state.deliveries[0].status).toBe('delivered')
    expect(received).toBeTruthy()
    expect(verifySignature(received!.body, received!.signature ?? undefined, secret)).toBe(true)
  })
})
