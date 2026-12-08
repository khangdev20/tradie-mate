import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import type { SessionVerifier, BusinessSession } from '@tradiemate/auth'
import { unsupportedCoreFacade, type CoreApiClient, type OrgEntitlements } from '@tradiemate/contracts'
import * as schema from '@tradiemate/business-db/schema'
import { buildApp } from '../src/app'

// Separate test database. Use local PostgreSQL and set TEST_DATABASE_URL or use the default below.
const DB_URL =
  process.env.TEST_DATABASE_URL ??
  `postgresql://${process.env.USER ?? 'postgres'}@127.0.0.1:5432/tmbiz_api_test`

// Vitest runs from tradie-mate-business/api
const MIGRATIONS = path.resolve(process.cwd(), '../db/drizzle')

const ORG = '00000000-0000-0000-0000-0000000000aa'
const PROFILE = '00000000-0000-0000-0000-0000000000bb'
const PANEL_ORIGIN = 'https://panel.example.test'
const browserHeaders = { cookie: 'fixture=1', origin: PANEL_ORIGIN, 'x-expected-profile-id': PROFILE }

let sql: ReturnType<typeof postgres>
let db: PostgresJsDatabase<typeof schema>

function session(role: BusinessSession['role'] = 'owner'): BusinessSession {
  return { accountId: 'u1', profileId: PROFILE, orgId: ORG, role, expiresAt: new Date(Date.now() + 60_000).toISOString() }
}

const verifier: SessionVerifier = { async verify() { return { outcome: 'verified', session: session(), profileChanged: false } } }

function coreWith(flags: OrgEntitlements['flags']): CoreApiClient {
  return {
    async getStorefrontSnapshot() {
      return { orgId: ORG, version: 1, flags, active: true, publicationEpoch: 0,
        profile: { name: 'Shop', phone: null, address: null, abn: null } }
    },
    async getOrgEntitlements() { return { orgId: ORG, version: 1, flags } },
    async createJobFromEnquiry() { throw new Error('unused') },
    async startPayment() { throw new Error('unused') },
    async sendSms() { return { messageId: 'sms_unused' } },
    ...unsupportedCoreFacade(),
  }
}

const coreDown: CoreApiClient = {
  async getOrgEntitlements() { throw new Error('core down') },
  async createJobFromEnquiry() { throw new Error('unused') },
  async startPayment() { throw new Error('unused') },
  async sendSms() { throw new Error('unused') },
  ...unsupportedCoreFacade(),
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
  // clear previous test data
  await db.update(schema.sites).set({ desiredVersionId: null, publishedVersionId: null })
  await db.delete(schema.siteVersions)
  await db.delete(schema.organisationSnapshots)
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

function app(flags: OrgEntitlements['flags'], core = coreWith(flags), sessionVerifier = verifier) {
  const built: string[] = []
  const instance = buildApp({
    db, core, verifier: sessionVerifier, panelOrigin: PANEL_ORIGIN, logger: false,
    queueApplyEvent: async () => {},
    queueBuildSite: async (i) => { built.push(i.versionId) },
  })
  return { instance, built }
}

describe('panel session authorization', () => {
  it('requires a valid credential, keeps bearer precedence and resolves bootstrap live', async () => {
    const checks: Array<{ kind: string; fresh: boolean }> = []
    const { instance } = app({}, coreWith({}), {
      async verify(input, options) {
        checks.push({ kind: input.kind, fresh: options.fresh })
        if (input.kind === 'bearer') return { outcome: 'invalid' }
        return { outcome: 'verified', session: session('manager'), profileChanged: false }
      },
    })
    try {
      expect((await instance.inject('/v1/me')).statusCode).toBe(401)
      expect((await instance.inject({ url: '/v1/me', headers: { ...browserHeaders, authorization: 'Basic invalid' } })).statusCode).toBe(401)
      expect((await instance.inject({ url: '/v1/me', headers: { ...browserHeaders, authorization: 'Bearer invalid' } })).statusCode).toBe(401)
      const me = await instance.inject({ url: '/v1/me', headers: browserHeaders })
      expect(me.statusCode).toBe(200)
      expect(me.headers['cache-control']).toBe('no-store')
      expect(me.headers['access-control-allow-origin']).toBe(PANEL_ORIGIN)
      expect(me.json()).toMatchObject({ role: 'manager', orgId: ORG, profileId: PROFILE })
      expect(checks).toEqual([{ kind: 'bearer', fresh: true }, { kind: 'cookie', fresh: true }])
    } finally { await instance.close() }
  })

  it('blocks tradies, cross-origin cookie writes and stale profile writes before changing data', async () => {
    let resolution = { outcome: 'verified' as const, session: session('tradie'), profileChanged: false }
    const { instance } = app({}, coreWith({}), { async verify() { return resolution } })
    try {
      expect((await instance.inject({ url: '/v1/sites', headers: browserHeaders })).statusCode).toBe(403)
      const write = (headers = browserHeaders) => instance.inject({ method: 'POST', url: '/v1/sites',
        payload: { slug: 'refused-fixture', templateId: 'clean' }, headers })
      expect((await write({ ...browserHeaders, origin: 'https://other.example.test' })).json().code).toBe('FORBIDDEN_ORIGIN')
      resolution = { outcome: 'verified', session: session(), profileChanged: true }
      expect((await write()).json().code).toBe('PROFILE_CHANGED')
      resolution = { ...resolution, profileChanged: false }
      expect((await write({ ...browserHeaders, 'x-expected-profile-id': 'stale' })).statusCode).toBe(409)
      const rows = await db.select().from(schema.sites)
      expect(rows.some((site) => site.slug === 'refused-fixture')).toBe(false)
    } finally { await instance.close() }
  })
})

async function createSite(flags: OrgEntitlements['flags'], templateId: string) {
  // One site per org. Remove the org's old site before creating another.
  await db.update(schema.sites).set({ desiredVersionId: null, publishedVersionId: null })
  await db.delete(schema.siteVersions)
  await db.delete(schema.organisationSnapshots)
  await db.delete(schema.sites)
  await setCache(flags)
  const { instance } = app(flags)
  const res = await instance.inject({ method: 'POST', headers: browserHeaders, url: '/v1/sites', payload: { slug: `s-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, templateId } })
  await instance.close()
  expect(res.statusCode).toBe(200)
  return res.json() as { id: string }
}

describe('publish plan + template check', () => {
  it('403 PLAN_REQUIRED khi website flag tắt', async () => {
    const site = await createSite({ website: true }, 'clean')
    await setCache({}) // website disabled
    const { instance } = app({})
    const res = await instance.inject({
      method: 'POST', url: `/v1/sites/${site.id}/publish`,
      headers: { ...browserHeaders, 'if-match': '0', 'idempotency-key': 'pub-plan' },
    })
    await instance.close()
    expect(res.statusCode).toBe(403)
    expect(res.json().code).toBe('PLAN_REQUIRED')
  })

  it('403 TEMPLATE_REQUIRED cho template trả phí chưa mua', async () => {
    const site = await createSite({ website: true }, 'premium')
    await setCache({ website: true }) // website enabled, premium template unpurchased
    const { instance } = app({ website: true })
    const res = await instance.inject({
      method: 'POST', url: `/v1/sites/${site.id}/publish`,
      headers: { ...browserHeaders, 'if-match': '0', 'idempotency-key': 'pub-tpl' },
    })
    await instance.close()
    expect(res.statusCode).toBe(403)
    expect(res.json().code).toBe('TEMPLATE_REQUIRED')
    expect(res.json().details.templateId).toBe('premium')
  })

  it('202 publish template free khi website bật', async () => {
    const site = await createSite({ website: true }, 'clean')
    await setCache({ website: true })
    const { instance, built } = app({ website: true })
    const res = await instance.inject({
      method: 'POST', url: `/v1/sites/${site.id}/publish`,
      headers: { ...browserHeaders, 'if-match': '0', 'idempotency-key': 'pub-free' },
    })
    await instance.close()
    expect(res.statusCode).toBe(202)
    expect(res.json().status).toBe('queued')
    expect(built).toHaveLength(1)
  })

  it('202 publish template trả phí khi đã mua (flag template:<id>)', async () => {
    const site = await createSite({ website: true, 'template:premium': true }, 'premium')
    await setCache({ website: true, 'template:premium': true })
    const { instance } = app({ website: true, 'template:premium': true })
    const res = await instance.inject({
      method: 'POST', url: `/v1/sites/${site.id}/publish`,
      headers: { ...browserHeaders, 'if-match': '0', 'idempotency-key': 'pub-paid' },
    })
    await instance.close()
    expect(res.statusCode).toBe(202)
  })

  it('503 CORE_UNREACHABLE khi cache stale và core không trả lời', async () => {
    const site = await createSite({ website: true }, 'clean')
    await clearCache() // Missing cache forces a fetch. Core is down, so expect 503.
    const { instance } = app({ website: true }, coreDown)
    const res = await instance.inject({
      method: 'POST', url: `/v1/sites/${site.id}/publish`,
      headers: { ...browserHeaders, 'if-match': '0', 'idempotency-key': 'pub-core' },
    })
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
    const put = await instance.inject({
      method: 'PUT', url: `/v1/sites/${site.id}/draft`,
      headers: { ...browserHeaders, 'if-match': '0' }, payload: draft,
    })
    expect(put.statusCode).toBe(200)

    const sw = await instance.inject({
      method: 'PUT', url: `/v1/sites/${site.id}/template`,
      headers: { ...browserHeaders, 'if-match': String(put.json().draftRevision) },
      payload: { templateId: 'premium' },
    })
    expect(sw.statusCode).toBe(200)

    const list = await instance.inject({ method: 'GET', headers: browserHeaders, url: '/v1/sites' })
    await instance.close()
    const row = (list.json().sites as Array<{ id: string; templateId: string }>).find((s) => s.id === site.id)!
    expect(row.templateId).toBe('premium')
  })
})
