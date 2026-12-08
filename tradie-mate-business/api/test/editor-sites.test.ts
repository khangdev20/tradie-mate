/**
 * ADR-0043 / editor wiring: If-Match, Idempotency-Key, duplicate slug, roles, desiredVersion.
 * Disposable loopback DB only (TEST_DATABASE_URL / tmbiz_api_test).
 */
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import type { SessionVerifier, BusinessSession } from '@tradiemate/auth'
import { unsupportedCoreFacade, type CoreApiClient, type OrgEntitlements } from '@tradiemate/contracts'
import * as schema from '@tradiemate/business-db/schema'
import { buildApp } from '../src/app'

const DB_URL =
  process.env.TEST_DATABASE_URL ??
  `postgresql://${process.env.USER ?? 'postgres'}@127.0.0.1:5432/tmbiz_api_test`
const MIGRATIONS = path.resolve(process.cwd(), '../db/drizzle')

const ORG_A = '00000000-0000-0000-0000-0000000000aa'
const ORG_B = '00000000-0000-0000-0000-0000000000bb'
const PROFILE_A = '00000000-0000-0000-0000-0000000000a1'
const PROFILE_B = '00000000-0000-0000-0000-0000000000b1'
const PANEL_ORIGIN = 'https://panel.example.test'

const headersA = { cookie: 'fixture=1', origin: PANEL_ORIGIN, 'x-expected-profile-id': PROFILE_A }
const headersB = { cookie: 'fixture=1', origin: PANEL_ORIGIN, 'x-expected-profile-id': PROFILE_B }

let sql: ReturnType<typeof postgres>
let db: PostgresJsDatabase<typeof schema>

function session(orgId: string, profileId: string, role: BusinessSession['role'] = 'owner'): BusinessSession {
  return { accountId: 'u1', profileId, orgId, role, expiresAt: new Date(Date.now() + 60_000).toISOString() }
}

function verifier(orgId: string, profileId: string, role: BusinessSession['role'] = 'owner'): SessionVerifier {
  return { async verify() { return { outcome: 'verified', session: session(orgId, profileId, role), profileChanged: false } } }
}

function core(flags: OrgEntitlements['flags'], orgId = ORG_A): CoreApiClient {
  return {
    async getStorefrontSnapshot() {
      return {
        orgId, version: 1, flags, active: true, publicationEpoch: 0,
        profile: { name: 'Shop', phone: null, address: null, abn: null },
      }
    },
    async getOrgEntitlements() { return { orgId, version: 1, flags } },
    async createJobFromEnquiry() { throw new Error('unused') },
    async startPayment() { throw new Error('unused') },
    async sendSms() { return { messageId: 'sms' } },
    ...unsupportedCoreFacade(),
  }
}

async function setCache(orgId: string, flags: OrgEntitlements['flags']) {
  await db.insert(schema.entitlementsCache).values({ orgId, version: 1, flags, fetchedAt: new Date() })
    .onConflictDoUpdate({ target: schema.entitlementsCache.orgId, set: { flags, version: 1, fetchedAt: new Date() } })
}

function appFor(orgId: string, profileId: string, role: BusinessSession['role'] = 'owner', flags: OrgEntitlements['flags'] = { website: true }) {
  const built: string[] = []
  const instance = buildApp({
    db, core: core(flags, orgId), verifier: verifier(orgId, profileId, role),
    panelOrigin: PANEL_ORIGIN, logger: false,
    queueApplyEvent: async () => {},
    queueBuildSite: async (i) => { built.push(i.versionId) },
  })
  return { instance, built }
}

const draftDoc = (slug: string, headline = 'Hello') => ({
  schemaVersion: 2 as const,
  slug,
  templateId: 'clean',
  layout: [{ id: 'hero', type: 'hero' as const, variant: 'clean', hidden: false }],
  themeOverrides: {},
  content: { hero: { headline, showCallButton: true } },
})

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

  await db.update(schema.sites).set({ desiredVersionId: null, publishedVersionId: null })
  await db.delete(schema.siteVersions)
  await db.delete(schema.organisationSnapshots)
  await db.delete(schema.idempotencyKeys)
  await db.delete(schema.sites)
  await db.delete(schema.templates)
  await db.insert(schema.templates).values([
    {
      id: 'clean', name: 'Clean', tier: 'free', status: 'live', trades: [], priceCents: 0, presetVersion: 1,
      preset: {
        templateId: 'clean',
        sections: [{ id: 'hero', type: 'hero', variant: 'clean', hidden: false }],
        theme: { brandColor: '#1f6feb', buttonShape: 'rounded', stickyCallBar: true },
      },
    },
    {
      id: 'premium', name: 'Premium', tier: 'paid', status: 'live', stripePriceId: 'price_x',
      trades: ['plumber'], priceCents: 9900, presetVersion: 1,
      preset: {
        templateId: 'premium',
        sections: [{ id: 'hero', type: 'hero', variant: 'premium', hidden: false }],
        theme: { brandColor: '#000000', buttonShape: 'pill', stickyCallBar: true },
      },
    },
  ])
  await setCache(ORG_A, { website: true })
  await setCache(ORG_B, { website: true })
})

afterAll(async () => { await sql?.end() })

beforeEach(async () => {
  await db.update(schema.sites).set({ desiredVersionId: null, publishedVersionId: null })
  await db.delete(schema.siteVersions)
  await db.delete(schema.organisationSnapshots)
  await db.delete(schema.idempotencyKeys)
  await db.delete(schema.sites)
})

async function createSite(slug: string, orgId = ORG_A, profileId = PROFILE_A, templateId = 'clean') {
  const { instance } = appFor(orgId, profileId)
  const res = await instance.inject({
    method: 'POST', url: '/v1/sites', headers: orgId === ORG_A ? headersA : headersB,
    payload: { slug, templateId },
  })
  await instance.close()
  expect(res.statusCode, res.body).toBe(200)
  return res.json() as { id: string; draftRevision: number; slug: string }
}

describe('ADR-0043 POST /v1/sites slug', () => {
  it('409 on duplicate slug and accepts a user-chosen slug', async () => {
    await createSite('dave-plumbing')
    const { instance } = appFor(ORG_B, PROFILE_B)
    try {
      const dup = await instance.inject({
        method: 'POST', url: '/v1/sites', headers: headersB,
        payload: { slug: 'dave-plumbing', templateId: 'clean' },
      })
      expect(dup.statusCode).toBe(409)
      expect(dup.json().code).toBe('CONFLICT')
      expect(dup.json().details.slug).toBe('dave-plumbing')
    } finally { await instance.close() }
  })

  it('422 for an invalid slug shape', async () => {
    const { instance } = appFor(ORG_A, PROFILE_A)
    try {
      const res = await instance.inject({
        method: 'POST', url: '/v1/sites', headers: headersA,
        payload: { slug: 'Bad_Slug!', templateId: 'clean' },
      })
      expect(res.statusCode).toBe(422)
    } finally { await instance.close() }
  })
})

describe('ADR-0043 draft If-Match', () => {
  it('428 when If-Match is missing; 409 with details.draftRevision when stale', async () => {
    const site = await createSite('draft-match')
    const { instance } = appFor(ORG_A, PROFILE_A)
    try {
      const missing = await instance.inject({
        method: 'PUT', url: `/v1/sites/${site.id}/draft`, headers: headersA,
        payload: draftDoc(site.slug),
      })
      expect(missing.statusCode).toBe(428)
      expect(missing.json().code).toBe('PRECONDITION_REQUIRED')

      const ok = await instance.inject({
        method: 'PUT', url: `/v1/sites/${site.id}/draft`,
        headers: { ...headersA, 'if-match': '0' }, payload: draftDoc(site.slug, 'One'),
      })
      expect(ok.statusCode).toBe(200)
      expect(ok.json().draftRevision).toBe(1)

      const stale = await instance.inject({
        method: 'PUT', url: `/v1/sites/${site.id}/draft`,
        headers: { ...headersA, 'if-match': '0' }, payload: draftDoc(site.slug, 'Two'),
      })
      expect(stale.statusCode).toBe(409)
      expect(stale.json().details.draftRevision).toBe(1)
    } finally { await instance.close() }
  })

  it('allows a manager to save; blocks a tradie', async () => {
    const site = await createSite('role-draft')
    const manager = appFor(ORG_A, PROFILE_A, 'manager')
    const tradie = appFor(ORG_A, PROFILE_A, 'tradie')
    try {
      const ok = await manager.instance.inject({
        method: 'PUT', url: `/v1/sites/${site.id}/draft`,
        headers: { ...headersA, 'if-match': '0' }, payload: draftDoc(site.slug),
      })
      expect(ok.statusCode).toBe(200)
      const denied = await tradie.instance.inject({
        method: 'PUT', url: `/v1/sites/${site.id}/draft`,
        headers: { ...headersA, 'if-match': '0' }, payload: draftDoc(site.slug),
      })
      expect(denied.statusCode).toBe(403)
    } finally {
      await manager.instance.close()
      await tradie.instance.close()
    }
  })

  it('cross-org draft returns 404', async () => {
    const site = await createSite('org-a-only')
    const { instance } = appFor(ORG_B, PROFILE_B)
    try {
      const res = await instance.inject({
        method: 'PUT', url: `/v1/sites/${site.id}/draft`,
        headers: { ...headersB, 'if-match': '0' }, payload: draftDoc('org-a-only'),
      })
      expect(res.statusCode).toBe(404)
    } finally { await instance.close() }
  })
})

describe('ADR-0043 template If-Match', () => {
  it('requires If-Match and conflicts on a stale revision', async () => {
    const site = await createSite('tpl-match')
    const { instance } = appFor(ORG_A, PROFILE_A)
    try {
      expect((await instance.inject({
        method: 'PUT', url: `/v1/sites/${site.id}/template`, headers: headersA,
        payload: { templateId: 'premium' },
      })).statusCode).toBe(428)

      const stale = await instance.inject({
        method: 'PUT', url: `/v1/sites/${site.id}/template`,
        headers: { ...headersA, 'if-match': '9' }, payload: { templateId: 'premium' },
      })
      expect(stale.statusCode).toBe(409)
      expect(stale.json().details.draftRevision).toBe(0)
    } finally { await instance.close() }
  })
})

describe('ADR-0043 publish If-Match + Idempotency-Key + desiredVersion', () => {
  it('428 without If-Match; 422 without Idempotency-Key; 409 on stale revision', async () => {
    const site = await createSite('pub-headers')
    const { instance } = appFor(ORG_A, PROFILE_A)
    try {
      expect((await instance.inject({
        method: 'POST', url: `/v1/sites/${site.id}/publish`,
        headers: { ...headersA, 'idempotency-key': 'k1' },
      })).statusCode).toBe(428)
      expect((await instance.inject({
        method: 'POST', url: `/v1/sites/${site.id}/publish`,
        headers: { ...headersA, 'if-match': '0' },
      })).statusCode).toBe(422)
      expect((await instance.inject({
        method: 'POST', url: `/v1/sites/${site.id}/publish`,
        headers: { ...headersA, 'if-match': '3', 'idempotency-key': 'k2' },
      })).json()).toMatchObject({ code: 'CONFLICT', details: { draftRevision: 0 } })
    } finally { await instance.close() }
  })

  it('queues one version, sets desiredVersionId, and replays the same key', async () => {
    const site = await createSite('pub-idem')
    const { instance, built } = appFor(ORG_A, PROFILE_A)
    try {
      const first = await instance.inject({
        method: 'POST', url: `/v1/sites/${site.id}/publish`,
        headers: { ...headersA, 'if-match': '0', 'idempotency-key': 'same-intent' },
      })
      expect(first.statusCode).toBe(202)
      const body = first.json()
      expect(body.status).toBe('queued')
      expect(built).toEqual([body.versionId])

      const [row] = await db.select().from(schema.sites).where(eq(schema.sites.id, site.id))
      expect(row.desiredVersionId).toBe(body.versionId)

      const replay = await instance.inject({
        method: 'POST', url: `/v1/sites/${site.id}/publish`,
        headers: { ...headersA, 'if-match': '0', 'idempotency-key': 'same-intent' },
      })
      expect(replay.statusCode).toBe(202)
      expect(replay.json()).toEqual(body)
      expect(built).toHaveLength(1)

      const versions = await db.select().from(schema.siteVersions).where(eq(schema.siteVersions.siteId, site.id))
      expect(versions).toHaveLength(1)
    } finally { await instance.close() }
  })

  it('TEMPLATE_REQUIRED for an unpaid template; manager may publish a free one', async () => {
    const paid = await createSite('paid-gate', ORG_A, PROFILE_A, 'premium')
    const unpaid = appFor(ORG_A, PROFILE_A, 'owner', { website: true })
    try {
      const res = await unpaid.instance.inject({
        method: 'POST', url: `/v1/sites/${paid.id}/publish`,
        headers: { ...headersA, 'if-match': '0', 'idempotency-key': 'paid' },
      })
      expect(res.statusCode).toBe(403)
      expect(res.json().code).toBe('TEMPLATE_REQUIRED')
    } finally { await unpaid.instance.close() }

    const free = await createSite('mgr-pub')
    const manager = appFor(ORG_A, PROFILE_A, 'manager')
    try {
      const res = await manager.instance.inject({
        method: 'POST', url: `/v1/sites/${free.id}/publish`,
        headers: { ...headersA, 'if-match': '0', 'idempotency-key': 'mgr-pub' },
      })
      expect(res.statusCode).toBe(202)
      const [row] = await db.select().from(schema.sites).where(eq(schema.sites.id, free.id))
      expect(row.desiredVersionId).toBe(res.json().versionId)
    } finally { await manager.instance.close() }
  })
})

describe('ADR-0043 rollback Idempotency-Key', () => {
  it('requires Idempotency-Key and replays the same restore', async () => {
    const site = await createSite('rb-idem')
    const { instance, built } = appFor(ORG_A, PROFILE_A)
    try {
      const pub = await instance.inject({
        method: 'POST', url: `/v1/sites/${site.id}/publish`,
        headers: { ...headersA, 'if-match': '0', 'idempotency-key': 'first-pub' },
      })
      expect(pub.statusCode).toBe(202)
      const versionId = pub.json().versionId as string
      await db.update(schema.sites).set({ status: 'live', publishedVersionId: versionId }).where(eq(schema.sites.id, site.id))

      expect((await instance.inject({
        method: 'POST', url: `/v1/sites/${site.id}/rollback`,
        headers: headersA, payload: { versionId },
      })).statusCode).toBe(422)

      const first = await instance.inject({
        method: 'POST', url: `/v1/sites/${site.id}/rollback`,
        headers: { ...headersA, 'idempotency-key': 'restore-v1' }, payload: { versionId },
      })
      expect(first.statusCode).toBe(202)
      const second = await instance.inject({
        method: 'POST', url: `/v1/sites/${site.id}/rollback`,
        headers: { ...headersA, 'idempotency-key': 'restore-v1' }, payload: { versionId },
      })
      expect(second.json()).toEqual(first.json())
      expect(built.filter((id) => id === first.json().versionId)).toHaveLength(1)

      const [row] = await db.select().from(schema.sites).where(eq(schema.sites.id, site.id))
      expect(row.desiredVersionId).toBe(first.json().versionId)
    } finally { await instance.close() }
  })
})
