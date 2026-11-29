import { afterEach, describe, expect, it, vi } from 'vitest'
import { signPayload, type ApplyEventJob, type CoreEvent } from '@tradiemate/contracts'
import { eventsRoutes } from '../src/routes/events'
import Fastify from 'fastify'

const SECRET = 'a'.repeat(48)
const ORG = '00000000-0000-0000-0000-0000000000cc'

function event(): CoreEvent {
  return {
    id: '88888888-8888-8888-8888-888888888888',
    type: 'entitlements.changed', orgId: ORG, version: 1,
    occurredAt: new Date().toISOString(), flags: { website: true },
  } as CoreEvent
}

function appWithFakeQueue() {
  const added: ApplyEventJob[] = []
  const app = Fastify({ logger: false })
  const fakeQueue = { add: async (_name: string, data: ApplyEventJob) => { added.push(data) } }
  app.register(eventsRoutes, {
    applyEvent: fakeQueue as unknown as Parameters<typeof eventsRoutes>[1]['applyEvent'],
    webhookSecret: SECRET,
  })
  return { app, added }
}

afterEach(() => vi.restoreAllMocks())

describe('POST /events/core', () => {
  it('401 khi chữ ký sai, không enqueue', async () => {
    const { app, added } = appWithFakeQueue()
    const raw = JSON.stringify(event())
    const res = await app.inject({
      method: 'POST', url: '/events/core',
      headers: { 'content-type': 'application/json', 'x-tradiemate-signature': 'sha256=deadbeef' },
      payload: raw,
    })
    await app.close()
    expect(res.statusCode).toBe(401)
    expect(added).toHaveLength(0)
  })

  it('200 và enqueue khi chữ ký đúng', async () => {
    const { app, added } = appWithFakeQueue()
    const raw = JSON.stringify(event())
    const res = await app.inject({
      method: 'POST', url: '/events/core',
      headers: { 'content-type': 'application/json', 'x-tradiemate-signature': signPayload(raw, SECRET) },
      payload: raw,
    })
    await app.close()
    expect(res.statusCode).toBe(200)
    expect(added).toHaveLength(1)
    expect(added[0]).toMatchObject({ kind: 'core-event' })
  })

  it('401 khi thiếu chữ ký', async () => {
    const { app, added } = appWithFakeQueue()
    const raw = JSON.stringify(event())
    const res = await app.inject({
      method: 'POST', url: '/events/core',
      headers: { 'content-type': 'application/json' },
      payload: raw,
    })
    await app.close()
    expect(res.statusCode).toBe(401)
    expect(added).toHaveLength(0)
  })
})
