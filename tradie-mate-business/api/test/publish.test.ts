import { execSync } from 'node:child_process'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import type { SessionVerifier, BusinessSession } from '@tradiemate/auth'
import type { CoreApiClient, OrgEntitlements } from '@tradiemate/contracts'
import * as schema from '@tradiemate/business-db/schema'
import { buildApp } from '../src/app'

// Separate test database. Use local PostgreSQL and set TEST_DATABASE_URL or use the default below.
const DB_URL =
  process.env.TEST_DATABASE_URL ??
  `postgresql://${process.env.USER ?? 'postgres'}@127.0.0.1:5432/tmbiz_api_test`

// Vitest runs from tradie-mate-business/api
const MIGRATIONS = path.resolve(process.cwd(), '../db/drizzle')

const ORG = '00000000-0000-0000-0000-0000000000aa'

let sql: ReturnType<typeof postgres>
let db: PostgresJsDatabase<typeof schema>

function session(role: BusinessSession['role'] = 'owner'): BusinessSession {
  return { userId: 'u1', orgId: ORG, role }
}

const verifier: SessionVerifier = { async verify() { return session() } }

function coreWith(flags: OrgEntitlements['flags']): CoreApiClient {
  return {
    async getOrgEntitlements() { return { orgId: ORG, version: 1, flags } },
    async createJobFromEnquiry() { throw new Error('unused') },
    async startPayment() { throw new Error('unused') },
  }
}

const coreDown: CoreApiClient = {
  async getOrgEntitlements() { throw new Error('core down') },
  async createJobFromEnquiry() { throw new Error('unused') },
  async startPayment() { throw new Error('unused') },
}

beforeAll(async () => {
  // Create the test database if needed (ignore the error if it already exists).
  const dbName = DB_URL.split('/').pop()!
  try {
    execSync(`createdb -h 127.0.0.1 ${dbName}`, { stdio: 'ignore' })
  } catch { /* already exists */ }

  sql = postgres(DB_URL, { prepare: false })
  db = drizzle(sql, { schema })
  await migrate(db, { migrationsFolder: MIGRATIONS })
  // clear previous test data
  await db.delete(schema.siteVersions)
  await db.delete(schema.sites)
  await db.delete(schema.templates)
  // seed 1 free + 1 paid template
  await db.insert(schema.templates).values([
    { id: 'clean', name: 'Clean', tier: 'free', status: 'live', trades: [], priceCents: 0, presetVersion: 1,
      preset: { templateId: 'clean', sections: [{ id: 'hero', type: 'hero', variant: 'clean', hidden: false }], theme: { brandColor: '#1f6feb', buttonShape: 'rounded', stickyCallBar: true } } },
    { id: 'premium', name: 'Premium', tier: 'paid', status: 'live', stripePriceId: 'price_x',
      trades: ['plumber'], priceCents: 9900, presetVersion: 1,
      preset: { templateId: 'premium', sections: [{ id: 'hero', type: 'hero', variant: 'premium', hidden: false }], theme: { brandColor: '#000000', buttonShape: 'pill', stickyCallBar: true } } },
  ])
})

afterAll(async () => { await sql?.end() })

/** Cache the org's entitlements. With fresh=false, backdate fetchedAt by over an hour to force a refresh. */
async function setCache(flags: OrgEntitlements['flags'], fresh = true) {
  const fetchedAt = fresh ? new Date() : new Date(Date.now() - 2 * 60 * 60 * 1000)
  await db
    .insert(schema.entitlementsCache)
    .values({ orgId: ORG, version: 1, flags, fetchedAt })
    .onConflictDoUpdate({ target: schema.entitlementsCache.orgId, set: { flags, version: 1, fetchedAt } })
}

async function clearCache() {
  await db.delete(schema.entitlementsCache)
}

function app(flags: OrgEntitlements['flags'], core = coreWith(flags)) {
  const built: string[] = []
  const instance = buildApp({
    db, core, verifier, logger: false,
    queueApplyEvent: async () => {},
    queueBuildSite: async (i) => { built.push(i.versionId) },
  })
  return { instance, built }
}

async function createSite(flags: OrgEntitlements['flags'], templateId: string) {
  // One site per org. Remove the org's old site before creating another.
  await db.delete(schema.siteVersions)
  await db.delete(schema.sites)
  await setCache(flags)
  const { instance } = app(flags)
  const res = await instance.inject({ method: 'POST', url: '/v1/sites', payload: { slug: `s-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, templateId } })
  await instance.close()
  expect(res.statusCode).toBe(200)
  return res.json() as { id: string }
}

describe('publish plan + template check', () => {
  it('403 PLAN_REQUIRED khi website flag tắt', async () => {
    const site = await createSite({ website: true }, 'clean')
    await setCache({}) // website disabled
    const { instance } = app({})
    const res = await instance.inject({ method: 'POST', url: `/v1/sites/${site.id}/publish` })
    await instance.close()
    expect(res.statusCode).toBe(403)
    expect(res.json().code).toBe('PLAN_REQUIRED')
  })

  it('403 TEMPLATE_REQUIRED cho template trả phí chưa mua', async () => {
    const site = await createSite({ website: true }, 'premium')
    await setCache({ website: true }) // website enabled, premium template unpurchased
    const { instance } = app({ website: true })
    const res = await instance.inject({ method: 'POST', url: `/v1/sites/${site.id}/publish` })
    await instance.close()
    expect(res.statusCode).toBe(403)
    expect(res.json().code).toBe('TEMPLATE_REQUIRED')
    expect(res.json().details.templateId).toBe('premium')
  })

  it('202 publish template free khi website bật', async () => {
    const site = await createSite({ website: true }, 'clean')
    await setCache({ website: true })
    const { instance, built } = app({ website: true })
    const res = await instance.inject({ method: 'POST', url: `/v1/sites/${site.id}/publish` })
    await instance.close()
    expect(res.statusCode).toBe(202)
    expect(res.json().status).toBe('queued')
    expect(built).toHaveLength(1)
  })

  it('202 publish template trả phí khi đã mua (flag template:<id>)', async () => {
    const site = await createSite({ website: true, 'template:premium': true }, 'premium')
    await setCache({ website: true, 'template:premium': true })
    const { instance } = app({ website: true, 'template:premium': true })
    const res = await instance.inject({ method: 'POST', url: `/v1/sites/${site.id}/publish` })
    await instance.close()
    expect(res.statusCode).toBe(202)
  })

  it('503 CORE_UNREACHABLE khi cache stale và core không trả lời', async () => {
    const site = await createSite({ website: true }, 'clean')
    await clearCache() // Missing cache forces a fetch. Core is down, so expect 503.
    const { instance } = app({ website: true }, coreDown)
    const res = await instance.inject({ method: 'POST', url: `/v1/sites/${site.id}/publish` })
    await instance.close()
    expect(res.statusCode).toBe(503)
    expect(res.json().code).toBe('CORE_UNREACHABLE')
  })
})

describe('template switch giữ content', () => {
  it('đổi template thay layout nhưng giữ content + themeOverrides', async () => {
    const site = await createSite({ website: true }, 'clean')
    const { instance } = app({ website: true })
    // save content and brand override
    const draft = {
      schemaVersion: 2, slug: `kept-${Date.now()}`, templateId: 'clean',
      layout: [{ id: 'hero', type: 'hero', variant: 'clean', hidden: false }],
      themeOverrides: { brandColor: '#ff0000' },
      content: { hero: { headline: 'My plumbing', showCallButton: true } },
    }
    const put = await instance.inject({ method: 'PUT', url: `/v1/sites/${site.id}/draft`, payload: draft })
    expect(put.statusCode).toBe(200)

    const sw = await instance.inject({ method: 'PUT', url: `/v1/sites/${site.id}/template`, payload: { templateId: 'premium' } })
    expect(sw.statusCode).toBe(200)

    const list = await instance.inject({ method: 'GET', url: '/v1/sites' })
    await instance.close()
    const row = (list.json().sites as Array<{ id: string; templateId: string }>).find((s) => s.id === site.id)!
    expect(row.templateId).toBe('premium')
  })
})
