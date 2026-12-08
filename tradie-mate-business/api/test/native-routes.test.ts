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

const headersA = {
  cookie: 'fixture=1',
  origin: PANEL_ORIGIN,
  'x-expected-profile-id': PROFILE_A,
}
const headersB = {
  cookie: 'fixture=1',
  origin: PANEL_ORIGIN,
  'x-expected-profile-id': PROFILE_B,
}

let sql: ReturnType<typeof postgres>
let db: PostgresJsDatabase<typeof schema>
let siteA: string
let siteB: string

function sessionFor(orgId: string, profileId: string, role: BusinessSession['role'] = 'owner'): BusinessSession {
  return {
    accountId: 'u1',
    profileId,
    orgId,
    role,
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  }
}

function verifierFor(orgId: string, profileId: string, role: BusinessSession['role'] = 'owner'): SessionVerifier {
  return {
    async verify() {
      return { outcome: 'verified', session: sessionFor(orgId, profileId, role), profileChanged: false }
    },
  }
}

function coreWith(flags: OrgEntitlements['flags'], orgId = ORG_A): CoreApiClient {
  return {
    async getStorefrontStatus() { return { active: true, publicationEpoch: 0 } },
    async getStorefrontSnapshot() {
      return { orgId, version: 1, flags, active: true, publicationEpoch: 0,
        profile: { name: 'Shop', phone: null, address: null, abn: null } }
    },
    async getOrgEntitlements() {
      return { orgId, version: 1, flags }
    },
    async createJobFromEnquiry() {
      return {
        jobId: '00000000-0000-0000-0000-0000000000j1',
        customerId: '00000000-0000-0000-0000-0000000000c1',
      }
    },
    async startPayment() {
      throw new Error('unused')
    },
    async sendSms() {
      return { messageId: 'sms_1' }
    },
    ...unsupportedCoreFacade(),
  }
}

async function setCache(orgId: string, flags: OrgEntitlements['flags']) {
  await db
    .insert(schema.entitlementsCache)
    .values({ orgId, version: 1, flags, fetchedAt: new Date() })
    .onConflictDoUpdate({
      target: schema.entitlementsCache.orgId,
      set: { flags, version: 1, fetchedAt: new Date() },
    })
}

function appFor(orgId: string, profileId: string, role: BusinessSession['role'] = 'owner') {
  return buildApp({
    db,
    core: coreWith({ website: true }, orgId),
    verifier: verifierFor(orgId, profileId, role),
    panelOrigin: PANEL_ORIGIN,
    logger: false,
    publicLimit: async () => 0,
    queueApplyEvent: async () => {},
    queueBuildSite: async () => {},
  })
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

  await db.delete(schema.enquiryPhotos)
  await db.delete(schema.enquiries)
  await db.delete(schema.domainChecks)
  await db.delete(schema.customDomains)
  await db.delete(schema.siteAssets)
  await db.delete(schema.trafficEvents)
  await db.delete(schema.trafficDaily)
  await db.update(schema.sites).set({ desiredVersionId: null, publishedVersionId: null })
  await db.delete(schema.siteVersions)
  await db.delete(schema.organisationSnapshots)
  await db.delete(schema.sites)
  await db.delete(schema.templates)
  await db.delete(schema.entitlementsCache)
  await db.delete(schema.idempotencyKeys)
  // audit_log is append-only (partition trigger) — never delete in tests

  await db.insert(schema.templates).values({
    id: 'clean',
    name: 'Clean',
    tier: 'free',
    status: 'live',
    trades: [],
    priceCents: 0,
    presetVersion: 1,
    preset: {
      templateId: 'clean',
      sections: [{ id: 'hero', type: 'hero', variant: 'clean', hidden: false }],
      theme: { brandColor: '#1f6feb', buttonShape: 'rounded', stickyCallBar: true },
    },
  })

  await setCache(ORG_A, { website: true })
  await setCache(ORG_B, { website: true })

  const [a] = await db
    .insert(schema.sites)
    .values({
      orgId: ORG_A,
      slug: 'org-a-site',
      templateId: 'clean',
      draft: {
        schemaVersion: 2,
        slug: 'org-a-site',
        templateId: 'clean',
        layout: [{ id: 'hero', type: 'hero', variant: 'clean', hidden: false }],
        themeOverrides: {},
        content: {},
      },
    })
    .returning({ id: schema.sites.id })
  const [b] = await db
    .insert(schema.sites)
    .values({
      orgId: ORG_B,
      slug: 'org-b-site',
      templateId: 'clean',
      draft: {
        schemaVersion: 2,
        slug: 'org-b-site',
        templateId: 'clean',
        layout: [{ id: 'hero', type: 'hero', variant: 'clean', hidden: false }],
        themeOverrides: {},
        content: {},
      },
    })
    .returning({ id: schema.sites.id })
  siteA = a.id
  siteB = b.id
})

beforeEach(async () => {
  await db.delete(schema.enquiryPhotos)
  await db.delete(schema.enquiries)
  await db.delete(schema.domainChecks)
  await db.delete(schema.customDomains)
  await db.delete(schema.siteAssets)
  await db.delete(schema.trafficEvents)
  await db.delete(schema.trafficDaily)
  await db.delete(schema.idempotencyKeys)
})

afterAll(async () => {
  await sql?.end()
})

describe('docs + health', () => {
  it('serves openapi and health', async () => {
    const instance = appFor(ORG_A, PROFILE_A)
    try {
      expect((await instance.inject('/health')).statusCode).toBe(200)
      const docs = await instance.inject('/docs')
      expect(docs.statusCode).toBe(200)
      expect(docs.body).toContain('swagger')
      const openapi = await instance.inject('/docs/openapi.json')
      expect(openapi.statusCode).toBe(200)
      expect(openapi.json().openapi).toBe('3.0.3')
      expect(openapi.json().paths['/v1/enquiries']).toBeTruthy()
    } finally {
      await instance.close()
    }
  })
})

describe('auth / roles / validation', () => {
  it('401 without credentials on Native routes', async () => {
    const instance = appFor(ORG_A, PROFILE_A)
    try {
      expect((await instance.inject('/v1/enquiries')).statusCode).toBe(401)
      expect((await instance.inject(`/v1/sites/${siteA}/domains`)).statusCode).toBe(401)
      expect((await instance.inject('/v1/traffic')).statusCode).toBe(401)
    } finally {
      await instance.close()
    }
  })

  it('403 for tradie role', async () => {
    const instance = appFor(ORG_A, PROFILE_A, 'tradie')
    try {
      expect((await instance.inject({ url: '/v1/enquiries', headers: headersA })).statusCode).toBe(403)
    } finally {
      await instance.close()
    }
  })

  it('403 for manager on owner-only domain connect', async () => {
    const instance = appFor(ORG_A, PROFILE_A, 'manager')
    try {
      const res = await instance.inject({
        method: 'POST',
        url: `/v1/sites/${siteA}/domains`,
        headers: headersA,
        payload: { hostname: 'manager-denied.example.test' },
      })
      expect(res.statusCode).toBe(403)
      expect(res.json().code).toBe('FORBIDDEN_ROLE')
    } finally {
      await instance.close()
    }
  })

  it('422 on invalid enquiry close reason', async () => {
    const instance = appFor(ORG_A, PROFILE_A)
    try {
      const [enq] = await db
        .insert(schema.enquiries)
        .values({
          orgId: ORG_A,
          siteId: siteA,
          name: 'Pat',
          phone: '+61400000000',
          message: 'Leak',
          kind: 'quote',
        })
        .returning({ id: schema.enquiries.id })
      const res = await instance.inject({
        method: 'POST',
        url: `/v1/enquiries/${enq.id}/close`,
        headers: headersA,
        payload: { reason: 'not-a-real-reason' },
      })
      expect(res.statusCode).toBe(422)
      expect(res.json().code).toBe('VALIDATION')
    } finally {
      await instance.close()
    }
  })

  it('404 for missing enquiry in org', async () => {
    const instance = appFor(ORG_A, PROFILE_A)
    try {
      const res = await instance.inject({
        url: '/v1/enquiries/00000000-0000-0000-0000-000000000099',
        headers: headersA,
      })
      expect(res.statusCode).toBe(404)
    } finally {
      await instance.close()
    }
  })
})

describe('tenant isolation', () => {
  it('never returns another business enquiry or site detail', async () => {
    const [foreign] = await db
      .insert(schema.enquiries)
      .values({
        orgId: ORG_B,
        siteId: siteB,
        name: 'Secret',
        phone: '+61411111111',
        message: 'Do not leak',
        kind: 'booking',
      })
      .returning({ id: schema.enquiries.id })

    const instanceA = appFor(ORG_A, PROFILE_A)
    try {
      const list = await instanceA.inject({ url: '/v1/enquiries', headers: headersA })
      expect(list.statusCode).toBe(200)
      expect(list.json().items.some((i: { id: string }) => i.id === foreign.id)).toBe(false)

      const detail = await instanceA.inject({ url: `/v1/enquiries/${foreign.id}`, headers: headersA })
      expect(detail.statusCode).toBe(404)

      const site = await instanceA.inject({ url: `/v1/sites/${siteB}`, headers: headersA })
      expect(site.statusCode).toBe(404)
    } finally {
      await instanceA.close()
    }

    const instanceB = appFor(ORG_B, PROFILE_B)
    try {
      const detail = await instanceB.inject({ url: `/v1/enquiries/${foreign.id}`, headers: headersB })
      expect(detail.statusCode).toBe(200)
      expect(detail.json().id).toBe(foreign.id)
    } finally {
      await instanceB.close()
    }
  })
})

describe('sites draft concurrency + versions', () => {
  it('increments draftRevision and CONFLICT on stale If-Match', async () => {
    const instance = appFor(ORG_A, PROFILE_A)
    try {
      const draft = {
        schemaVersion: 2,
        slug: 'org-a-site',
        templateId: 'clean',
        layout: [{ id: 'hero', type: 'hero', variant: 'clean', hidden: false }],
        themeOverrides: {},
        content: { hero: { headline: 'One', showCallButton: true } },
      }
      const first = await instance.inject({
        method: 'PUT',
        url: `/v1/sites/${siteA}/draft`,
        headers: { ...headersA, 'if-match': '0' },
        payload: draft,
      })
      expect(first.statusCode).toBe(200)
      expect(first.json().draftRevision).toBe(1)

      const stale = await instance.inject({
        method: 'PUT',
        url: `/v1/sites/${siteA}/draft`,
        headers: { ...headersA, 'if-match': '0' },
        payload: { ...draft, content: { hero: { headline: 'Two', showCallButton: true } } },
      })
      expect(stale.statusCode).toBe(409)
      expect(stale.json().code).toBe('CONFLICT')

      const versions = await instance.inject({
        method: 'POST',
        url: `/v1/sites/${siteA}/publish`,
        headers: { ...headersA, 'if-match': '1', 'idempotency-key': 'publish-native-1' },
      })
      expect(versions.statusCode).toBe(202)
      const list = await instance.inject({ url: `/v1/sites/${siteA}/versions`, headers: headersA })
      expect(list.statusCode).toBe(200)
      expect(list.json().items[0].status).toBe('queued')
    } finally {
      await instance.close()
    }
  })
})

describe('assets + domains', () => {
  it('creates and soft-deletes assets; connects domains as owner', async () => {
    const instance = appFor(ORG_A, PROFILE_A)
    try {
      const created = await instance.inject({
        method: 'POST',
        url: `/v1/sites/${siteA}/assets`,
        headers: headersA,
        payload: { kind: 'photo', contentType: 'image/jpeg' },
      })
      expect(created.statusCode, created.body).toBe(200)
      expect(created.json().uploadUrl).toContain('upload.example.test')
      const assetId = created.json().assetId as string

      const complete = await instance.inject({
        method: 'POST',
        url: `/v1/sites/${siteA}/assets/${assetId}/complete`,
        headers: headersA,
        payload: { sha256: 'a'.repeat(64), bytes: 12 },
      })
      expect(complete.statusCode).toBe(200)

      const del = await instance.inject({
        method: 'DELETE',
        url: `/v1/sites/${siteA}/assets/${assetId}`,
        headers: headersA,
      })
      expect(del.statusCode).toBe(200)

      const domain = await instance.inject({
        method: 'POST',
        url: `/v1/sites/${siteA}/domains`,
        headers: { ...headersA, 'idempotency-key': 'dom-1' },
        payload: { hostname: 'dave.example.test' },
      })
      expect(domain.statusCode).toBe(200)
      expect(domain.json().hostname).toBe('dave.example.test')
      expect(domain.json().dnsRecords.length).toBeGreaterThan(0)
    } finally {
      await instance.close()
    }
  })
})

describe('enquiries + public ingest + traffic', () => {
  it('public enquiry/track then panel list/reply/traffic', async () => {
    const instance = appFor(ORG_A, PROFILE_A)
    try {
      const [site] = await db.select().from(schema.sites).where(eq(schema.sites.id, siteA))
      const [version] = await db.insert(schema.siteVersions).values({
        orgId: ORG_A, siteId: siteA, number: 99, document: site.draft, buildStatus: 'succeeded', r2Prefix: 'fixture/',
      }).returning()
      await db.update(schema.sites).set({ status: 'live', publishedVersionId: version.id }).where(eq(schema.sites.id, siteA))
      const pub = await instance.inject({
        method: 'POST',
        url: '/public/enquiries',
        headers: { host: 'org-a-site.tradiemate.site' },
        payload: {
          hostname: 'org-a-site.tradiemate.site',
          name: 'Alex',
          phone: '+61422222222',
          message: 'Need a plumber',
          kind: 'booking',
          visitorHash: 'visitor-hash-abc123',
        },
      })
      expect(pub.statusCode).toBe(200)
      expect(pub.json().status).toBe('new')
      expect(pub.json().phone).toBeUndefined()

      const track = await instance.inject({
        method: 'POST',
        url: '/public/track',
        headers: { host: 'org-a-site.tradiemate.site' },
        payload: {
          hostname: 'org-a-site.tradiemate.site',
          kind: 'view',
          path: '/',
          source: 'direct',
          device: 'mobile',
          visitorHash: 'visitor-hash-abc123',
        },
      })
      expect(track.statusCode).toBe(200)

      const list = await instance.inject({ url: '/v1/enquiries', headers: headersA })
      expect(list.statusCode).toBe(200)
      expect(list.json().items).toHaveLength(1)
      const enquiryId = list.json().items[0].id as string

      const reply = await instance.inject({
        method: 'POST',
        url: `/v1/enquiries/${enquiryId}/reply`,
        headers: headersA,
        payload: { text: 'On my way tomorrow' },
      })
      expect(reply.statusCode).toBe(200)
      expect(reply.json().status).toBe('replied')

      const traffic = await instance.inject({ url: '/v1/traffic?range=7d', headers: headersA })
      expect(traffic.statusCode).toBe(200)
      expect(traffic.json().current.visits).toBeGreaterThanOrEqual(1)

      const breakdown = await instance.inject({
        url: '/v1/traffic/breakdown?by=device',
        headers: headersA,
      })
      expect(breakdown.statusCode).toBe(200)
      expect(breakdown.json().windowDays).toBe(90)
    } finally {
      await instance.close()
    }
  })
})
