import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const fixture = process.env.CORE_DISPATCH_TEST_DATABASE_URL
const workerFixture = process.env.CORE_WORKER_TEST_DATABASE_URL

describe.skipIf(!fixture || !workerFixture)('ADR-0041 outbox dispatcher with a restricted worker login', () => {
  let owner: ReturnType<typeof postgres>
  let worker: ReturnType<typeof postgres>
  let OutboxService: typeof import('../../src/services/outbox.service').OutboxService

  beforeAll(async () => {
    for (const [connection, user] of [[fixture!, 'c1_test'], [workerFixture!, 'tm_core_worker_fixture']]) {
      const url = new URL(connection)
      if (url.hostname !== '127.0.0.1' || url.username !== user) throw new Error('Use disposable loopback fixtures')
    }
    owner = postgres(fixture!)
    worker = postgres(workerFixture!)
    vi.stubEnv('DATABASE_URL', workerFixture!)
    vi.stubEnv('BUSINESS_WEBHOOK_URL', 'http://127.0.0.1:4100/events/core')
    await (await import('../../src/config/db')).assertCoreRole('tm_core_worker')
    ;({ OutboxService } = await import('../../src/services/outbox.service'))
  })

  afterAll(async () => {
    vi.unstubAllEnvs()
    await owner?.end()
    await worker?.end()
  })

  it('reclaims expired leases and advances other events while a delivery waits for its deadline', async () => {
    const orgId = randomUUID()
    const slow = randomUUID()
    const ready = randomUUID()
    const lease = randomUUID()
    // dispatchPending claims the oldest pending rows globally. Clear leftovers from
    // other suites so this test's fixtures are the only candidates (ADR-0046).
    await owner`delete from outbox`
    await owner`insert into outbox (id, org_id, type, version, payload, lease_id, lease_until, created_at)
      values
        (${slow}, ${orgId}, 'entitlements.changed', 1, ${owner.json({ id: slow })}, null, null, now() - interval '1 minute'),
        (${ready}, ${orgId}, 'entitlements.changed', 2, ${owner.json({ id: ready })}, ${lease}, now() - interval '1 minute', now())`
    const delivered: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (_url, init?: RequestInit) => {
      const { id } = JSON.parse(String(init?.body)) as { id: string }
      delivered.push(id)
      if (id !== slow) return new Response('ok')
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('Delivery timed out')), { once: true })
      })
    }))
    try {
      const sending = OutboxService.dispatchPending(2)
      await vi.waitFor(async () => {
        expect((await owner`select status from outbox where id = ${ready}`)[0].status).toBe('sent')
      })
      expect((await owner`select status, lease_id from outbox where id = ${slow}`)[0])
        .toMatchObject({ status: 'pending', lease_id: expect.any(String) })
      expect(await OutboxService.dispatchPending()).toEqual({ sent: 0, failed: 0, skipped: 0 })
      expect(delivered).toEqual([slow, ready])
      await expect(sending).resolves.toEqual({ sent: 1, failed: 1, skipped: 0 })
      expect((await owner`select attempts, lease_id, last_error from outbox where id = ${slow}`)[0])
        .toEqual({ attempts: 1, lease_id: null, last_error: 'Delivery timed out' })
      await expect(worker`update outbox set payload = '{}'::jsonb where id = ${slow}`)
        .rejects.toMatchObject({ code: '42501' })
    } finally {
      vi.unstubAllGlobals()
      await owner`delete from outbox where org_id = ${orgId}`
    }
  }, 8_000)
})
