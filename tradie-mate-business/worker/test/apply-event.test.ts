import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { eq } from 'drizzle-orm'
import postgres from 'postgres'
import * as schema from '@tradiemate/business-db/schema'
import { unsupportedCoreFacade, type CoreEvent } from '@tradiemate/contracts'
import { applyEvent } from '../src/jobs/apply-event'
import { reconcile } from '../src/jobs/reconcile'

const DB_URL =
  process.env.TEST_DATABASE_URL ??
  `postgresql://${process.env.USER ?? 'postgres'}@127.0.0.1:5432/tmbiz_worker_test`
const MIGRATIONS = path.resolve(process.cwd(), '../db/drizzle')
const ORG = '00000000-0000-0000-0000-0000000000bb'

let sql: ReturnType<typeof postgres>
let db: PostgresJsDatabase<typeof schema>

function entEvent(id: string, version: number, flags: Record<string, boolean | number>): CoreEvent {
  return {
    id, type: 'entitlements.changed', orgId: ORG, version,
    occurredAt: new Date().toISOString(), flags,
  } as CoreEvent
}

beforeAll(async () => {
  if (!process.env.TEST_DATABASE_URL) {
    const dbName = new URL(DB_URL).pathname.slice(1)
    try {
      execFileSync('createdb', ['--no-password', '-h', '127.0.0.1', dbName], { stdio: 'ignore' })
    } catch {
      // The default local database may already exist.
    }
  }
  sql = postgres(DB_URL, { prepare: false })
  db = drizzle(sql, { schema })
  await migrate(db, { migrationsFolder: MIGRATIONS })
})

afterAll(async () => { await sql?.end() })

beforeEach(async () => {
  await db.delete(schema.eventInbox)
  await db.delete(schema.entitlementsCache)
  await db.delete(schema.organisationSnapshots)
  // known_orgs() also enumerates sites; keep reconcile fixtures deterministic.
  await db.delete(schema.sites)
})

describe('apply-event', () => {
  it('ghi event_inbox và upsert cache cho entitlements.changed', async () => {
    const r = await applyEvent(db, { kind: 'core-event', raw: entEvent('11111111-1111-1111-1111-111111111111', 5, { website: true }) })
    expect(r.applied).toBe(true)
    const [cache] = await db.select().from(schema.entitlementsCache).where(eq(schema.entitlementsCache.orgId, ORG))
    expect(cache.version).toBe(5)
    expect(cache.flags).toEqual({ website: true })
  })

  it('bỏ qua event id trùng (idempotent)', async () => {
    const ev = entEvent('22222222-2222-2222-2222-222222222222', 1, { website: true })
    await applyEvent(db, { kind: 'core-event', raw: ev })
    const again = await applyEvent(db, { kind: 'core-event', raw: ev })
    expect(again.applied).toBe(false)
    const rows = await db.select().from(schema.eventInbox)
    expect(rows).toHaveLength(1)
  })

  it('không hạ version khi event cũ hơn tới sau', async () => {
    await applyEvent(db, { kind: 'core-event', raw: entEvent('33333333-3333-3333-3333-333333333333', 10, { website: true }) })
    await applyEvent(db, { kind: 'core-event', raw: entEvent('44444444-4444-4444-4444-444444444444', 3, { website: false }) })
    const [cache] = await db.select().from(schema.entitlementsCache).where(eq(schema.entitlementsCache.orgId, ORG))
    expect(cache.version).toBe(10) // older versions never overwrite the cache
    expect(cache.flags).toEqual({ website: true })
  })

  it('lưu type lạ vào inbox nhưng không đụng cache', async () => {
    const unknown = { id: '55555555-5555-5555-5555-555555555555', type: 'review.added', orgId: ORG, version: 2, occurredAt: new Date().toISOString(), reviewId: '66666666-6666-6666-6666-666666666666', memberId: '77777777-7777-7777-7777-777777777777' } as CoreEvent
    const r = await applyEvent(db, { kind: 'core-event', raw: unknown })
    expect(r.applied).toBe(true)
    const inbox = await db.select().from(schema.eventInbox)
    expect(inbox).toHaveLength(1)
    const cache = await db.select().from(schema.entitlementsCache)
    expect(cache).toHaveLength(0)
  })

  it('entitlements-pull từ API upsert cache theo version', async () => {
    await applyEvent(db, { kind: 'entitlements-pull', orgId: ORG, version: 7, flags: { website: true, 'template:premium': true } })
    const [cache] = await db.select().from(schema.entitlementsCache).where(eq(schema.entitlementsCache.orgId, ORG))
    expect(cache.version).toBe(7)
  })
})

it('allows an authoritative same-version snapshot to repair incorrect flags', async () => {
  await applyEvent(db, { kind: 'entitlements-pull', orgId: ORG, version: 7, flags: { website: false } })
  await applyEvent(db, { kind: 'snapshot-pull', snapshot: {
    orgId: ORG, version: 7, flags: { website: true }, active: true, publicationEpoch: 0,
    profile: { name: 'Shop', phone: null, address: null, abn: null },
  } })
  const [cache] = await db.select().from(schema.entitlementsCache)
  expect(cache.flags).toEqual({ website: true })
})

describe('reconcile', () => {
  it('pull khi core version khác cache', async () => {
    await db.insert(schema.entitlementsCache).values({ orgId: ORG, version: 1, flags: { website: true }, fetchedAt: new Date() })
    const core = {
      async listActiveOrgs() { return { items: [{ id: ORG, version: 2 }], nextCursor: null } },
      async getStorefrontSnapshot() {
        return { orgId: ORG, version: 2, flags: { website: true, 'template:x': true },
          active: true, publicationEpoch: 0, profile: { name: 'Shop', phone: null, address: null, abn: null } }
      },
      async getOrgEntitlements() { return { orgId: ORG, version: 2, flags: { website: true, 'template:x': true } } },
      async createJobFromEnquiry() { throw new Error('x') },
      async startPayment() { throw new Error('x') },
      async sendSms() { throw new Error('x') },
      ...unsupportedCoreFacade(),
    }
    const r = await reconcile(db, core)
    expect(r.pulled).toBe(1)
    const [cache] = await db.select().from(schema.entitlementsCache)
    expect(cache.version).toBe(2)
  })
})
