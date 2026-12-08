import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { eq } from 'drizzle-orm'
import postgres from 'postgres'
import type { BusinessSession, SessionVerifier } from '@tradiemate/auth'
import {
  enquiriesListResponseSchema,
  overviewResponseSchema,
  templatesListResponseSchema,
  trafficSummaryResponseSchema,
  unsupportedCoreFacade,
  type CoreApiClient,
} from '@tradiemate/contracts'
import * as schema from '@tradiemate/business-db/schema'
import type { SiteDocument } from '@tradiemate/site-schema'
import { buildApp } from '../src/app'
import { CoreHttpError } from '../src/clients/core-client'

const DB_URL =
  process.env.TEST_DATABASE_URL ??
  `postgresql://${process.env.USER ?? 'postgres'}@127.0.0.1:5432/tmbiz_api_test`
const MIGRATIONS = path.resolve(process.cwd(), '../db/drizzle')

const ORG_A = '00000000-0000-0000-0000-0000000000aa'
const ORG_B = '00000000-0000-0000-0000-0000000000bb'
const ACCOUNT = '00000000-0000-0000-0000-0000000000ac'
const PROFILE_A = '00000000-0000-0000-0000-0000000000a1'
const PROFILE_B = '00000000-0000-0000-0000-0000000000b1'
const ENTITY = '00000000-0000-4000-8000-000000000e01'
const PANEL_ORIGIN = 'https://panel.example.test'
const headersA = { cookie: 'fixture=1', origin: PANEL_ORIGIN, 'x-expected-profile-id': PROFILE_A }

let sql: ReturnType<typeof postgres>
let db: PostgresJsDatabase<typeof schema>
let siteA: string
let siteB: string
let versionB: string

function verifierFor(role: BusinessSession['role'] = 'owner', orgId = ORG_A, profileId = PROFILE_A): SessionVerifier {
  return {
    async verify() {
      return {
        outcome: 'verified',
        session: { accountId: ACCOUNT, profileId, orgId, role, expiresAt: new Date(Date.now() + 60_000).toISOString() },
        profileChanged: false,
      }
    },
  }
}

const page = { items: [], nextCursor: null }

function makeCore(overrides: Record<string, unknown> = {}) {
  const core = {
    getStorefrontSnapshot: vi.fn(async () => ({ orgId: ORG_A, version: 1, flags: {}, active: true, publicationEpoch: 0,
      profile: { name: 'Shop', phone: null, address: null, abn: null } })),
    getOrgEntitlements: vi.fn(async () => ({ orgId: ORG_A, version: 1, flags: { website: true } })),
    createJobFromEnquiry: vi.fn(async () => ({ jobId: ENTITY, customerId: ENTITY })),
    startPayment: vi.fn(async () => ({ url: 'https://checkout.example.test/s/1' })),
    sendSms: vi.fn(async () => ({ messageId: 'sms_1' })),
    ...unsupportedCoreFacade(),
    listCustomers: vi.fn(async () => page),
    getCustomer: vi.fn(async () => ({ id: ENTITY, name: 'Sam' })),
    listCustomerJobs: vi.fn(async () => page),
    getPaymentsSummary: vi.fn(async () => ({ owedCents: 100 })),
    listInvoices: vi.fn(async () => page),
    getReports: vi.fn(async () => ({ period: 'month' })),
    getOverview: vi.fn(async () => ({ money: { owedCents: 1 }, today: [], needsAttention: [], recentPayments: [] })),
    getSchedule: vi.fn(async () => ({ from: '2026-12-01', to: '2026-12-07', days: [], unassigned: [] })),
    getQuotesSummary: vi.fn(async () => ({ winRate: null })),
    listQuotes: vi.fn(async () => page),
    getReviewsSummary: vi.fn(async () => ({ count: 0 })),
    listReviews: vi.fn(async () => page),
    getPanelContext: vi.fn(async () => ({
      profiles: [{ id: PROFILE_A, orgId: ORG_A, orgName: 'Dave Plumbing', role: 'owner', displayName: 'Dave' }],
      orgName: 'Dave Plumbing',
    })),
    updateCustomerNotes: vi.fn(async (..._args: unknown[]) => ({ ok: true as const })),
    assignJob: vi.fn(async () => ({ ok: true as const })),
    nudgeQuotes: vi.fn(async () => ({ nudged: 2 })),
    replyToReview: vi.fn(async () => ({ ok: true as const })),
    remindInvoice: vi.fn(async () => ({ messageId: 'sms_2' })),
    switchProfile: vi.fn(async () => ({ activeProfile: { id: PROFILE_B, orgId: ORG_B, orgName: 'Other', role: 'owner' } })),
  }
  return Object.assign(core, overrides) as typeof core
}

function appFor(core: object, role: BusinessSession['role'] = 'owner') {
  const built: string[] = []
  const instance = buildApp({
    db,
    core: core as CoreApiClient,
    verifier: verifierFor(role),
    panelOrigin: PANEL_ORIGIN,
    logger: false,
    queueApplyEvent: async () => {},
    queueBuildSite: async (i) => { built.push(i.versionId) },
  })
  return { instance, built }
}

const draft = (slug: string, headline = 'One') => ({
  schemaVersion: 2,
  slug,
  templateId: 'clean',
  layout: [{ id: 'hero', type: 'hero', variant: 'clean', hidden: false }],
  themeOverrides: {},
  content: { hero: { headline, showCallButton: true } },
}) as unknown as SiteDocument

async function setCache(orgId: string, flags: Record<string, boolean | number>) {
  await db
    .insert(schema.entitlementsCache)
    .values({ orgId, version: 1, flags, fetchedAt: new Date() })
    .onConflictDoUpdate({ target: schema.entitlementsCache.orgId, set: { flags, version: 1, fetchedAt: new Date() } })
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

  const preset = (id: string) => ({
    templateId: id,
    sections: [{ id: 'hero', type: 'hero' as const, variant: 'clean', hidden: false }],
    theme: { brandColor: '#1f6feb', buttonShape: 'rounded' as const, stickyCallBar: true },
  })
  await db.insert(schema.templates).values([
    { id: 'clean', name: 'Clean', tier: 'free', status: 'live', trades: [], priceCents: 0, presetVersion: 1, preset: preset('clean') },
    { id: 'harbour', name: 'Harbour', tier: 'paid', status: 'live', trades: [], priceCents: 4900, presetVersion: 1, preset: preset('harbour') },
  ])
  await setCache(ORG_A, { website: true })
  await setCache(ORG_B, { website: true })

  const [a] = await db.insert(schema.sites).values({ orgId: ORG_A, slug: 'facade-a', templateId: 'clean', draft: draft('facade-a') }).returning({ id: schema.sites.id })
  const [b] = await db.insert(schema.sites).values({ orgId: ORG_B, slug: 'facade-b', templateId: 'clean', draft: draft('facade-b') }).returning({ id: schema.sites.id })
  siteA = a.id
  siteB = b.id
  const [vb] = await db
    .insert(schema.siteVersions)
    .values({ orgId: ORG_B, siteId: siteB, number: 1, document: draft('facade-b') })
    .returning({ id: schema.siteVersions.id })
  versionB = vb.id
})

beforeEach(async () => {
  await db.delete(schema.enquiries)
  await db.delete(schema.trafficDaily)
  await db.delete(schema.idempotencyKeys)
  await db.update(schema.sites).set({ desiredVersionId: null, publishedVersionId: null, status: 'draft' }).where(eq(schema.sites.orgId, ORG_A))
  await db.delete(schema.siteVersions).where(eq(schema.siteVersions.orgId, ORG_A))
  await setCache(ORG_A, { website: true })
})

afterAll(async () => { await sql?.end() })

describe('facade auth + validation', () => {
  it('401 without credentials on every facade route', async () => {
    const { instance } = appFor(makeCore())
    try {
      for (const url of ['/v1/customers', `/v1/customers/${ENTITY}/jobs`, '/v1/payments/summary', '/v1/reports', '/v1/quotes', '/v1/reviews', '/v1/schedule?from=2026-12-01&to=2026-12-07', '/v1/overview']) {
        expect((await instance.inject(url)).statusCode, url).toBe(401)
      }
    } finally { await instance.close() }
  })

  it('403 for tradies and for managers on owner-only money routes', async () => {
    const core = makeCore()
    const tradie = appFor(core, 'tradie')
    const manager = appFor(core, 'manager')
    try {
      expect((await tradie.instance.inject({ url: '/v1/customers', headers: headersA })).statusCode).toBe(403)
      // ADR-0042 D11: every Payments read and the invoice reminder are owner only.
      for (const url of ['/v1/payments/summary', '/v1/reports', '/v1/payments/invoices']) {
        const res = await manager.instance.inject({ url, headers: headersA })
        expect(res.statusCode, url).toBe(403)
        expect(res.json().code).toBe('FORBIDDEN_ROLE')
      }
      const remind = await manager.instance.inject({
        method: 'POST', url: `/v1/payments/invoices/${ENTITY}/remind`, headers: { ...headersA, 'idempotency-key': 'm-1' },
      })
      expect(remind.statusCode).toBe(403)
      expect(remind.json().code).toBe('FORBIDDEN_ROLE')
      expect(core.getPaymentsSummary).not.toHaveBeenCalled()
      expect(core.listInvoices).not.toHaveBeenCalled()
      expect(core.remindInvoice).not.toHaveBeenCalled()
    } finally { await tradie.instance.close(); await manager.instance.close() }
  })

  it('redacts money for managers on Overview and Customers (ADR-0042 D11)', async () => {
    const money = { owedCents: 5000, overdueCents: 2000, paidThisMonthCents: 9000, gstCents: 818, nextPayoutCents: null, nextPayoutAt: null, keepForBasCents: 818 }
    const overview = {
      money,
      today: [],
      needsAttention: [
        { kind: 'invoice_overdue', id: ENTITY, label: 'Invoice INV-1 is overdue' },
        { kind: 'review_reply', id: ENTITY, label: 'A review needs a reply' },
      ],
      recentPayments: [{ invoiceId: ENTITY, amountCents: 9000, paidAt: '2026-12-01T00:00:00.000Z', customerName: 'Sam' }],
    }
    const customer = { id: ENTITY, name: 'Sam', phone: '0400000000', suburb: null, source: 'MANUAL', jobsCount: 2, spentCents: 9000, lastJobAt: null }
    const core = makeCore({
      getOverview: vi.fn(async () => overview),
      listCustomers: vi.fn(async () => ({ items: [customer], nextCursor: null })),
      getCustomer: vi.fn(async () => ({ ...customer, notes: null })),
    })
    const owner = appFor(core, 'owner')
    const manager = appFor(core, 'manager')
    try {
      const own = (await owner.instance.inject({ url: '/v1/overview', headers: headersA })).json()
      expect(own.core.money).toEqual(money)
      expect(own.core.recentPayments).toHaveLength(1)
      expect(own.core.needsAttention).toHaveLength(2)
      expect((await owner.instance.inject({ url: '/v1/customers', headers: headersA })).json().items[0].spentCents).toBe(9000)

      const res = await manager.instance.inject({ url: '/v1/overview', headers: headersA })
      expect(res.statusCode, res.body).toBe(200)
      const managed = res.json()
      expect(managed.core.money).toBeNull()
      expect(managed.core.recentPayments).toEqual([])
      expect(managed.core.needsAttention).toEqual([{ kind: 'review_reply', id: ENTITY, label: 'A review needs a reply' }])
      expect(JSON.stringify(managed)).not.toContain('9000')

      const list = (await manager.instance.inject({ url: '/v1/customers', headers: headersA })).json()
      expect(list.items[0]).toMatchObject({ name: 'Sam', jobsCount: 2, spentCents: null })
      const detail = (await manager.instance.inject({ url: `/v1/customers/${ENTITY}`, headers: headersA })).json()
      expect(detail).toMatchObject({ name: 'Sam', spentCents: null })
    } finally { await owner.instance.close(); await manager.instance.close() }
  })

  it('422 on bad query/params/body', async () => {
    const core = makeCore()
    const { instance } = appFor(core)
    try {
      expect((await instance.inject({ url: '/v1/customers?limit=500', headers: headersA })).statusCode).toBe(422)
      expect((await instance.inject({ url: '/v1/customers/not-a-uuid', headers: headersA })).statusCode).toBe(422)
      expect((await instance.inject({ url: '/v1/schedule?from=today&to=tomorrow', headers: headersA })).statusCode).toBe(422)
      expect((await instance.inject({ url: '/v1/reports?period=decade', headers: headersA })).statusCode).toBe(422)
      expect((await instance.inject({ url: '/v1/payments/invoices?status=paid', headers: headersA })).statusCode).toBe(422)
      const bad = await instance.inject({ method: 'PUT', url: `/v1/reviews/${ENTITY}/reply`, headers: headersA, payload: { reply: '' } })
      expect(bad.statusCode).toBe(422)
      expect(bad.json().code).toBe('VALIDATION')
      expect(core.listCustomers).not.toHaveBeenCalled()
      expect(core.replyToReview).not.toHaveBeenCalled()
    } finally { await instance.close() }
  })
})

describe('facade reads', () => {
  it('passes the session org (never a client-supplied one) and pagination to core', async () => {
    const core = makeCore()
    const { instance } = appFor(core)
    try {
      const res = await instance.inject({ url: `/v1/customers?limit=10&cursor=${ENTITY}&orgId=${ORG_B}`, headers: headersA })
      expect(res.statusCode).toBe(200)
      expect(res.json()).toEqual(page)
      expect(core.listCustomers).toHaveBeenCalledWith(ORG_A, { limit: 10, cursor: ENTITY })

      await instance.inject({ url: '/v1/payments/invoices?status=OVERDUE', headers: headersA })
      expect(core.listInvoices).toHaveBeenCalledWith(ORG_A, { status: 'OVERDUE', limit: 25 })

      await instance.inject({ url: '/v1/reports?period=week&from=2026-11-01', headers: headersA })
      expect(core.getReports).toHaveBeenCalledWith(ORG_A, { period: 'week', from: '2026-11-01' })

      await instance.inject({ url: '/v1/reviews?needsReply=true', headers: headersA })
      expect(core.listReviews).toHaveBeenCalledWith(ORG_A, { needsReply: true, limit: 25 })

      await instance.inject({ url: '/v1/quotes?state=opened', headers: headersA })
      expect(core.listQuotes).toHaveBeenCalledWith(ORG_A, { state: 'opened', limit: 25 })

      await instance.inject({ url: '/v1/schedule?from=2026-12-01&to=2026-12-07', headers: headersA })
      expect(core.getSchedule).toHaveBeenCalledWith(ORG_A, { from: '2026-12-01', to: '2026-12-07' })

      for (const url of ['/v1/payments/summary', '/v1/quotes/summary', '/v1/reviews/summary', `/v1/customers/${ENTITY}`]) {
        expect((await instance.inject({ url, headers: headersA })).statusCode, url).toBe(200)
      }
    } finally { await instance.close() }
  })

  it('maps core failures: 5xx/timeout → 502 CORE_UNAVAILABLE, 404 → NOT_FOUND, auth → CORE_AUTH', async () => {
    const timeout = Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })
    const core = makeCore({
      listCustomers: vi.fn(async () => { throw new CoreHttpError(503, 'down') }),
      getCustomer: vi.fn(async () => { throw new CoreHttpError(404, 'Customer not found.', 'CUSTOMER_NOT_FOUND') }),
      getPaymentsSummary: vi.fn(async () => { throw timeout }),
      listQuotes: vi.fn(async () => { throw new CoreHttpError(401, 'bad token') }),
    })
    const { instance } = appFor(core)
    try {
      const down = await instance.inject({ url: '/v1/customers', headers: headersA })
      expect(down.statusCode).toBe(502)
      expect(down.json().code).toBe('CORE_UNAVAILABLE')

      expect((await instance.inject({ url: `/v1/customers/${ENTITY}`, headers: headersA })).statusCode).toBe(404)

      const slow = await instance.inject({ url: '/v1/payments/summary', headers: headersA })
      expect(slow.statusCode).toBe(502)
      expect(slow.json().code).toBe('CORE_UNAVAILABLE')

      const auth = await instance.inject({ url: '/v1/quotes', headers: headersA })
      expect(auth.statusCode).toBe(502)
      expect(auth.json().code).toBe('CORE_AUTH')
    } finally { await instance.close() }
  })

  it('overview merges core with Native counts from the Business DB', async () => {
    await db.insert(schema.enquiries).values([
      { orgId: ORG_A, siteId: siteA, name: 'Pat', phone: '+61400000001', message: 'Leak', kind: 'quote' },
      { orgId: ORG_A, siteId: siteA, name: 'Lee', phone: '+61400000002', message: 'Tap', kind: 'quote', status: 'replied' },
      { orgId: ORG_B, siteId: siteB, name: 'Other', phone: '+61400000003', message: 'Nope', kind: 'quote' },
    ])
    await db.insert(schema.trafficDaily).values({
      orgId: ORG_A, siteId: siteA, day: new Date().toISOString().slice(0, 10), source: 'direct', visits: 12,
    })
    const core = makeCore()
    const { instance } = appFor(core)
    try {
      const res = await instance.inject({ url: '/v1/overview', headers: headersA })
      expect(res.statusCode, res.body).toBe(200)
      const body = res.json()
      expect(body.core.money.owedCents).toBe(1)
      expect(body.native).toMatchObject({ enquiriesNew: 1, enquiriesTotal: 2, viewsLast7Days: 12 })
      expect(core.getOverview).toHaveBeenCalledWith(ORG_A)

      const failing = appFor(makeCore({ getOverview: vi.fn(async () => { throw new CoreHttpError(500, 'boom') }) }))
      try {
        const down = await failing.instance.inject({ url: '/v1/overview', headers: headersA })
        expect(down.statusCode).toBe(502)
      } finally { await failing.instance.close() }
    } finally { await instance.close() }
  })
})

describe('website fields (ADR-0042 B3)', () => {
  const utcDay = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)

  it('enquiries carry a 120-character preview, null once redacted, never another org\'s', async () => {
    const long = `Leaking hot water unit in the laundry. ${'Water everywhere. '.repeat(10)}`
    await db.insert(schema.enquiries).values([
      { orgId: ORG_A, siteId: siteA, name: 'Pat', phone: '+61400000001', message: long, kind: 'quote' },
      { orgId: ORG_A, siteId: siteA, name: 'Gone', phone: '+61400000002', message: 'Private details', kind: 'quote', redactedAt: new Date() },
      { orgId: ORG_B, siteId: siteB, name: 'Other', phone: '+61400000003', message: 'Other org message', kind: 'quote' },
    ])
    const { instance } = appFor(makeCore())
    try {
      const res = await instance.inject({ url: '/v1/enquiries', headers: headersA })
      expect(res.statusCode, res.body).toBe(200)
      const body = enquiriesListResponseSchema.parse(res.json())
      const byPhone = new Map(res.json().items.map((e: { phone: string | null; messagePreview: string | null }) => [e.phone, e]))
      expect(body.items).toHaveLength(2)
      expect((byPhone.get('+61400000001') as { messagePreview: string }).messagePreview).toBe(long.slice(0, 120))
      expect((byPhone.get(null) as { messagePreview: string | null }).messagePreview).toBeNull()
      expect(res.body).not.toContain('Other org message')
      expect(res.body).not.toContain('Private details')
    } finally { await instance.close() }
  })

  it('enquiry paging keeps microsecond order: rows inside one millisecond are not skipped', async () => {
    // Same defect as Core in B2: the anchor went through a JS Date and lost microseconds.
    for (const [i, name] of ['One', 'Two', 'Three'].entries()) {
      await sql`insert into enquiries (org_id, site_id, name, phone, message, kind, created_at)
        values (${ORG_A}, ${siteA}, ${name}, '+61400000009', 'Same millisecond', 'quote', (${`2026-01-01T00:00:00.000${i + 1}00Z`}::text)::timestamptz)`
    }
    const { instance } = appFor(makeCore())
    try {
      const seen: string[] = []
      let cursor: string | null = null
      do {
        const url: string = `/v1/enquiries?limit=1${cursor ? `&cursor=${cursor}` : ''}`
        const res = await instance.inject({ url, headers: headersA })
        expect(res.statusCode, res.body).toBe(200)
        const body: { items: Array<{ name: string }>; nextCursor: string | null } = res.json()
        seen.push(...body.items.map((e) => e.name))
        cursor = body.nextCursor
      } while (cursor)
      expect(seen).toEqual(['Three', 'Two', 'One'])
    } finally { await instance.close() }
  })

  it('traffic adds one zero-filled point per UTC day in range', async () => {
    await db.insert(schema.trafficDaily).values([
      { orgId: ORG_A, siteId: siteA, day: utcDay(0), source: 'direct', visits: 5 },
      { orgId: ORG_A, siteId: siteA, day: utcDay(0), source: 'search', visits: 3 },
      { orgId: ORG_A, siteId: siteA, day: utcDay(-3), source: 'direct', visits: 2 },
      { orgId: ORG_A, siteId: siteA, day: utcDay(-9), source: 'direct', visits: 40 }, // outside 7 days
      { orgId: ORG_B, siteId: siteB, day: utcDay(0), source: 'direct', visits: 99 },
    ])
    const { instance } = appFor(makeCore())
    try {
      const res = await instance.inject({ url: '/v1/traffic?range=7d', headers: headersA })
      expect(res.statusCode, res.body).toBe(200)
      const body = trafficSummaryResponseSchema.parse(res.json())
      expect(body.series).toEqual([-6, -5, -4, -3, -2, -1, 0].map((d) => ({ date: utcDay(d), visits: d === 0 ? 8 : d === -3 ? 2 : 0 })))
      expect(body.current.visits).toBe(10)

      const year = trafficSummaryResponseSchema.parse((await instance.inject({ url: '/v1/traffic?range=12m', headers: headersA })).json())
      expect(year.series).toHaveLength(365)
      expect(year.series?.at(-1)).toEqual({ date: utcDay(0), visits: 8 })
    } finally { await instance.close() }
  })

  it('templates list adds price, currency, description and current; no Stripe price id', async () => {
    await sql`update templates set stripe_price_id = 'price_secret',
      preset = preset || '{"description": "Bold photos for harbour-side trades"}'::jsonb where id = 'harbour'`
    // Org B uses Harbour; that must not mark it current for org A.
    const [other] = await db.insert(schema.sites).values({ orgId: ORG_B, slug: 'facade-b-harbour', templateId: 'harbour', draft: draft('facade-b-harbour') })
      .returning({ id: schema.sites.id })
    const { instance } = appFor(makeCore())
    try {
      const res = await instance.inject({ url: '/v1/templates', headers: headersA })
      expect(res.statusCode, res.body).toBe(200)
      const body = templatesListResponseSchema.parse(res.json())
      expect(res.body).not.toContain('price_secret')
      expect(res.body).not.toContain('stripePriceId')
      const byId = new Map(body.templates.map((t) => [t.id, t]))
      expect(byId.get('clean')).toMatchObject({ tier: 'free', owned: true, priceCents: 0, currency: 'AUD', description: null, current: true })
      expect(byId.get('harbour')).toMatchObject({
        tier: 'paid', owned: false, priceCents: 4900, currency: 'AUD', description: 'Bold photos for harbour-side trades', current: false,
      })
    } finally {
      await instance.close()
      await db.delete(schema.sites).where(eq(schema.sites.id, other!.id))
      await sql`update templates set stripe_price_id = null, preset = preset - 'description' where id = 'harbour'`
    }
  })

  it('overview native adds month-to-date views and requests and the last publish time', async () => {
    const monthStart = `${utcDay(0).slice(0, 8)}01`
    const lastMonth = new Date(Date.parse(`${monthStart}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
    await db.insert(schema.trafficDaily).values([
      { orgId: ORG_A, siteId: siteA, day: utcDay(0), source: 'direct', visits: 12, requests: 3 },
      { orgId: ORG_A, siteId: siteA, day: monthStart, source: 'search', visits: 4, requests: 1 },
      { orgId: ORG_A, siteId: siteA, day: lastMonth, source: 'direct', visits: 100, requests: 50 },
      { orgId: ORG_B, siteId: siteB, day: utcDay(0), source: 'direct', visits: 99, requests: 9 },
    ])
    await db.insert(schema.siteVersions).values([
      { orgId: ORG_A, siteId: siteA, number: 1, document: draft('facade-a'), publishedAt: new Date('2026-11-20T01:00:00Z') },
      { orgId: ORG_A, siteId: siteA, number: 2, document: draft('facade-a'), publishedAt: new Date('2026-11-28T05:30:00Z') },
      { orgId: ORG_A, siteId: siteA, number: 3, document: draft('facade-a') }, // never published
    ])
    const { instance } = appFor(makeCore())
    try {
      const res = await instance.inject({ url: '/v1/overview', headers: headersA })
      expect(res.statusCode, res.body).toBe(200)
      const { native } = res.json()
      expect(native).toMatchObject({
        viewsThisMonth: 16, // today and the 1st, whether or not they are the same day
        requestsThisMonth: 4,
        lastPublishedAt: '2026-11-28T05:30:00.000Z',
      })
      expect(native.viewsLast7Days).toBeGreaterThanOrEqual(12)
      expect(overviewResponseSchema.shape.native.parse(native)).toBeTruthy()
    } finally { await instance.close() }

    const other = appFor(makeCore())
    try {
      // Org A's sessions only: an org with nothing published gets null.
      await db.delete(schema.siteVersions).where(eq(schema.siteVersions.orgId, ORG_A))
      expect((await other.instance.inject({ url: '/v1/overview', headers: headersA })).json().native.lastPublishedAt).toBeNull()
    } finally { await other.instance.close() }
  })
})

describe('customer balances and the owing filter (ADR-0042 B2)', () => {
  const customer = { id: ENTITY, name: 'Sam', phone: '0400000000', suburb: null, source: 'MANUAL', jobsCount: 2,
    spentCents: 9000, lastJobAt: null, owedCents: 21000, overdueCents: 11000 }

  it('owners see balances and can filter to customers who owe', async () => {
    const core = makeCore({
      listCustomers: vi.fn(async () => ({ items: [customer], nextCursor: null })),
      getCustomer: vi.fn(async () => customer),
    })
    const { instance } = appFor(core, 'owner')
    try {
      const res = await instance.inject({ url: '/v1/customers?owing=true&limit=5', headers: headersA })
      expect(res.statusCode, res.body).toBe(200)
      expect(res.json().items[0]).toMatchObject({ owedCents: 21000, overdueCents: 11000 })
      expect(core.listCustomers).toHaveBeenCalledWith(ORG_A, { limit: 5, owing: true })
      expect((await instance.inject({ url: `/v1/customers/${ENTITY}`, headers: headersA })).json()).toMatchObject({ owedCents: 21000 })
      expect((await instance.inject({ url: '/v1/customers?owing=yes', headers: headersA })).statusCode).toBe(422)
    } finally { await instance.close() }
  })

  it('managers get null balances and may not filter by who owes', async () => {
    const core = makeCore({
      listCustomers: vi.fn(async () => ({ items: [customer], nextCursor: null })),
      getCustomer: vi.fn(async () => customer),
    })
    const { instance } = appFor(core, 'manager')
    try {
      const list = (await instance.inject({ url: '/v1/customers', headers: headersA })).json()
      expect(list.items[0]).toMatchObject({ name: 'Sam', spentCents: null, owedCents: null, overdueCents: null })
      const detail = (await instance.inject({ url: `/v1/customers/${ENTITY}`, headers: headersA })).json()
      expect(detail).toMatchObject({ owedCents: null, overdueCents: null })
      expect(JSON.stringify([list, detail])).not.toMatch(/21000|11000|9000/)

      const owing = await instance.inject({ url: '/v1/customers?owing=true', headers: headersA })
      expect(owing.statusCode).toBe(403)
      expect(owing.json().code).toBe('FORBIDDEN_ROLE')
      expect(core.listCustomers).toHaveBeenCalledTimes(1)
    } finally { await instance.close() }
  })
})

describe('customer history (ADR-0042 B1)', () => {
  const history = {
    items: [
      { jobId: ENTITY, title: 'Leaking tap', status: 'INVOICED', scheduledAt: null, completedAt: '2026-12-01T00:00:00.000Z',
        invoice: { number: 'INV-7', status: 'SENT', totalCents: 11000, owedCents: 10000 } },
      { jobId: ENTITY, title: 'Hot water', status: 'UPCOMING', scheduledAt: null, completedAt: null, invoice: null },
    ],
    nextCursor: ENTITY,
  }

  it('owners get Core\'s page for the session org with the client\'s paging', async () => {
    const core = makeCore({ listCustomerJobs: vi.fn(async () => history) })
    const { instance } = appFor(core, 'owner')
    try {
      const res = await instance.inject({ url: `/v1/customers/${ENTITY}/jobs?limit=10&cursor=${ENTITY}&orgId=${ORG_B}`, headers: headersA })
      expect(res.statusCode, res.body).toBe(200)
      expect(res.json()).toEqual(history)
      expect(core.listCustomerJobs).toHaveBeenCalledWith(ORG_A, ENTITY, { limit: 10, cursor: ENTITY })
    } finally { await instance.close() }
  })

  it('managers see the invoice number and status but no amounts; tradies are refused', async () => {
    const core = makeCore({ listCustomerJobs: vi.fn(async () => history) })
    const manager = appFor(core, 'manager')
    const tradie = appFor(core, 'tradie')
    try {
      const res = await manager.instance.inject({ url: `/v1/customers/${ENTITY}/jobs`, headers: headersA })
      expect(res.statusCode, res.body).toBe(200)
      const body = res.json()
      expect(body.items[0].invoice).toEqual({ number: 'INV-7', status: 'SENT', totalCents: null, owedCents: null })
      expect(body.items[1].invoice).toBeNull()
      expect(body.nextCursor).toBe(ENTITY)
      expect(JSON.stringify(body)).not.toMatch(/11000|10000/)

      expect((await tradie.instance.inject({ url: `/v1/customers/${ENTITY}/jobs`, headers: headersA })).statusCode).toBe(403)
    } finally { await manager.instance.close(); await tradie.instance.close() }
  })

  it('validates input and maps Core failures', async () => {
    const core = makeCore({
      listCustomerJobs: vi.fn(async (_org: string, id: string) => {
        if (id === ENTITY) throw new CoreHttpError(404, 'Customer not found.', 'CUSTOMER_NOT_FOUND')
        throw new CoreHttpError(503, 'down')
      }),
    })
    const { instance } = appFor(core)
    try {
      expect((await instance.inject({ url: '/v1/customers/nope/jobs', headers: headersA })).statusCode).toBe(422)
      expect((await instance.inject({ url: `/v1/customers/${ENTITY}/jobs?limit=500`, headers: headersA })).statusCode).toBe(422)
      expect((await instance.inject({ url: `/v1/customers/${ENTITY}/jobs`, headers: headersA })).statusCode).toBe(404)
      const down = await instance.inject({ url: `/v1/customers/${ORG_B}/jobs`, headers: headersA })
      expect(down.statusCode).toBe(502)
      expect(down.json().code).toBe('CORE_UNAVAILABLE')
      expect(core.listCustomerJobs).toHaveBeenCalledTimes(2)
    } finally { await instance.close() }
  })
})

describe('keyset paging past the first page (ADR-0042 D15)', () => {
  async function pages(instance: Awaited<ReturnType<typeof appFor>>['instance'], base: string) {
    const seen: unknown[][] = []
    let cursor: string | null = null
    do {
      const url = `${base}${base.includes('?') ? '&' : '?'}limit=2${cursor ? `&cursor=${cursor}` : ''}`
      const res = await instance.inject({ url, headers: headersA })
      expect(res.statusCode, res.body).toBe(200)
      const body = res.json() as { items: Array<Record<string, unknown>>; nextCursor: string | null }
      seen.push(body.items.map((i) => i.name ?? i.number))
      cursor = body.nextCursor
    } while (cursor && seen.length < 10)
    return seen
  }

  it('GET /v1/enquiries walks every row, newest first, ties broken by id', async () => {
    const at = (minutes: number) => new Date(Date.UTC(2026, 11, 1, 0, minutes))
    const ids = ['00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000e2']
    await db.insert(schema.enquiries).values([
      { orgId: ORG_A, siteId: siteA, name: 'E1', phone: '+61400000001', message: 'a', createdAt: at(1) },
      { orgId: ORG_A, siteId: siteA, name: 'E2', phone: '+61400000002', message: 'b', createdAt: at(2) },
      { id: ids[0], orgId: ORG_A, siteId: siteA, name: 'E3a', phone: '+61400000003', message: 'c', createdAt: at(3) },
      { id: ids[1], orgId: ORG_A, siteId: siteA, name: 'E3b', phone: '+61400000004', message: 'd', createdAt: at(3) },
      { orgId: ORG_A, siteId: siteA, name: 'E5', phone: '+61400000005', message: 'e', createdAt: at(5) },
      { orgId: ORG_B, siteId: siteB, name: 'Other org', phone: '+61400000006', message: 'f', createdAt: at(4) },
    ])
    const { instance } = appFor(makeCore())
    try {
      expect(await pages(instance, '/v1/enquiries')).toEqual([['E5', 'E3b'], ['E3a', 'E2'], ['E1']])
      const bad = await instance.inject({ url: `/v1/enquiries?cursor=${ENTITY}`, headers: headersA })
      expect(bad.statusCode).toBe(422)
    } finally { await instance.close() }
  })

  it('GET /v1/sites/:id/versions walks every version by number', async () => {
    await db.insert(schema.siteVersions).values([1, 2, 3, 4, 5].map((number) => ({
      orgId: ORG_A, siteId: siteA, number, document: draft('facade-a'),
    })))
    const { instance } = appFor(makeCore())
    try {
      expect(await pages(instance, `/v1/sites/${siteA}/versions`)).toEqual([[5, 4], [3, 2], [1]])
      const bad = await instance.inject({ url: `/v1/sites/${siteA}/versions?cursor=${versionB}`, headers: headersA })
      expect(bad.statusCode).toBe(422)
    } finally { await instance.close() }
  })
})

describe('facade writes', () => {
  it('forwards Idempotency-Key and actor context; derives a stable key when absent', async () => {
    const core = makeCore()
    const { instance } = appFor(core)
    try {
      const withKey = await instance.inject({
        method: 'PUT', url: `/v1/customers/${ENTITY}/notes`,
        headers: { ...headersA, 'idempotency-key': 'client-key-1' }, payload: { notes: 'gate code 1234' },
      })
      expect(withKey.statusCode).toBe(200)
      expect(core.updateCustomerNotes).toHaveBeenCalledWith(ORG_A, ENTITY, 'gate code 1234', 'client-key-1', expect.objectContaining({ actorProfileId: PROFILE_A }))

      const send = () => instance.inject({
        method: 'PUT', url: `/v1/customers/${ENTITY}/notes`, headers: headersA, payload: { notes: 'same' },
      })
      await send(); await send()
      const keys = core.updateCustomerNotes.mock.calls.slice(1).map((c) => c[3])
      expect(keys[0]).toMatch(/^[0-9a-f]{64}$/)
      expect(keys[1]).toBe(keys[0])
    } finally { await instance.close() }
  })

  it('assignment, nudge, reply and remind reach core with session org', async () => {
    const core = makeCore()
    const { instance } = appFor(core)
    try {
      const assign = await instance.inject({
        method: 'PUT', url: `/v1/jobs/${ENTITY}/assignment`, headers: headersA,
        payload: { profileId: PROFILE_A, day: '2026-12-03' },
      })
      expect(assign.statusCode).toBe(200)
      expect(core.assignJob).toHaveBeenCalledWith(ORG_A, ENTITY, { profileId: PROFILE_A, day: '2026-12-03' }, expect.any(String), expect.anything())

      const nudge = await instance.inject({ method: 'POST', url: '/v1/quotes/nudge', headers: headersA })
      expect(nudge.json()).toEqual({ nudged: 2 })

      const reply = await instance.inject({
        method: 'PUT', url: `/v1/reviews/${ENTITY}/reply`, headers: headersA, payload: { reply: 'Thanks!' },
      })
      expect(reply.json()).toEqual({ ok: true })

      const remind = await instance.inject({
        method: 'POST', url: `/v1/payments/invoices/${ENTITY}/remind`, headers: { ...headersA, 'idempotency-key': 'rem-1' },
      })
      expect(remind.json()).toEqual({ messageId: 'sms_2' })
      expect(core.remindInvoice).toHaveBeenCalledWith(ORG_A, ENTITY, 'rem-1', expect.anything())
    } finally { await instance.close() }
  })

  it('surfaces core 409 docs block and core outage on writes', async () => {
    const core = makeCore({
      assignJob: vi.fn(async () => { throw new CoreHttpError(409, 'Expired licence', 'DOCS_EXPIRED', { code: 'DOCS_EXPIRED', docTypes: ['TRADE_LICENCE'] }) }),
      nudgeQuotes: vi.fn(async () => { throw new CoreHttpError(502, 'bad gateway') }),
      remindInvoice: vi.fn(async () => { throw new CoreHttpError(409, 'Quiet hours', 'SMS_QUIET_HOURS', { retryAfter: 60 }) }),
    })
    const { instance } = appFor(core)
    try {
      const blocked = await instance.inject({
        method: 'PUT', url: `/v1/jobs/${ENTITY}/assignment`, headers: headersA, payload: { profileId: PROFILE_A, day: '2026-12-03' },
      })
      expect(blocked.statusCode).toBe(409)
      expect(blocked.json().code).toBe('CONFLICT')
      expect(blocked.json().details).toMatchObject({ code: 'DOCS_EXPIRED' })

      const down = await instance.inject({ method: 'POST', url: '/v1/quotes/nudge', headers: headersA })
      expect(down.statusCode).toBe(502)
      expect(down.json().code).toBe('CORE_UNAVAILABLE')

      const quiet = await instance.inject({ method: 'POST', url: `/v1/payments/invoices/${ENTITY}/remind`, headers: headersA })
      expect(quiet.statusCode).toBe(409)
      expect(quiet.json().details).toEqual({ retryAfter: 60 })
    } finally { await instance.close() }
  })

  it('enforces Panel origin and expected profile on writes', async () => {
    const core = makeCore()
    const { instance } = appFor(core)
    try {
      const noOrigin = await instance.inject({
        method: 'PUT', url: `/v1/customers/${ENTITY}/notes`, headers: { cookie: 'fixture=1', 'x-expected-profile-id': PROFILE_A }, payload: { notes: 'x' },
      })
      expect(noOrigin.statusCode).toBe(403)
      expect(noOrigin.json().code).toBe('FORBIDDEN_ORIGIN')

      const stale = await instance.inject({
        method: 'PUT', url: `/v1/customers/${ENTITY}/notes`, headers: { ...headersA, 'x-expected-profile-id': PROFILE_B }, payload: { notes: 'x' },
      })
      expect(stale.statusCode).toBe(409)
      expect(stale.json().code).toBe('PROFILE_CHANGED')
      expect(core.updateCustomerNotes).not.toHaveBeenCalled()
    } finally { await instance.close() }
  })
})

describe('GET /v1/me enrichment + profile switch', () => {
  it('adds orgName, plan flags and profiles from core', async () => {
    await setCache(ORG_A, { website: true, 'template:harbour': true, teamMembersLimit: 5 })
    const core = makeCore()
    const { instance } = appFor(core)
    try {
      const res = await instance.inject({ url: '/v1/me', headers: { cookie: 'fixture=1' } })
      expect(res.statusCode).toBe(200)
      const me = res.json()
      expect(me).toMatchObject({ orgId: ORG_A, profileId: PROFILE_A, role: 'owner', orgName: 'Dave Plumbing' })
      expect(me.plan.website).toBe(true)
      expect(me.plan.flags).toMatchObject({ 'template:harbour': true, teamMembersLimit: 5 })
      expect(me.profiles).toHaveLength(1)
      expect(core.getPanelContext).toHaveBeenCalledWith(ACCOUNT, { profileId: PROFILE_A })
    } finally { await instance.close() }
  })

  it('still answers when core panel-context is down (degraded, not 5xx)', async () => {
    const core = makeCore({ getPanelContext: vi.fn(async () => { throw new CoreHttpError(503, 'down') }) })
    const { instance } = appFor(core)
    try {
      const res = await instance.inject({ url: '/v1/me', headers: { cookie: 'fixture=1' } })
      expect(res.statusCode).toBe(200)
      expect(res.json()).toMatchObject({ orgName: null, profiles: [], plan: { website: true } })
    } finally { await instance.close() }
  })

  it('forwards the caller credential to core when switching profile', async () => {
    const core = makeCore()
    const { instance } = appFor(core)
    try {
      const res = await instance.inject({ method: 'POST', url: '/v1/me/profile', headers: headersA, payload: { profileId: PROFILE_B } })
      expect(res.statusCode).toBe(200)
      expect(res.json().activeProfile.id).toBe(PROFILE_B)
      expect(core.switchProfile).toHaveBeenCalledWith({ kind: 'cookie', credential: 'fixture=1', profileId: PROFILE_B })

      const bearer = await instance.inject({
        method: 'POST', url: '/v1/me/profile',
        headers: { authorization: 'Bearer tok_abc', 'x-expected-profile-id': PROFILE_A }, payload: { profileId: PROFILE_B },
      })
      expect(bearer.statusCode).toBe(200)
      expect(core.switchProfile).toHaveBeenLastCalledWith({ kind: 'bearer', credential: 'tok_abc', profileId: PROFILE_B })

      expect((await instance.inject({ method: 'POST', url: '/v1/me/profile', headers: headersA, payload: { profileId: 'nope' } })).statusCode).toBe(422)
    } finally { await instance.close() }
  })

  it('maps core profile errors', async () => {
    const notFound = appFor(makeCore({ switchProfile: vi.fn(async () => { throw new CoreHttpError(404, 'Profile not found', 'PROFILE_NOT_FOUND') }) }))
    const ended = appFor(makeCore({ switchProfile: vi.fn(async () => { throw new CoreHttpError(403, 'Profile access ended', 'PROFILE_ENDED') }) }))
    const down = appFor(makeCore({ switchProfile: vi.fn(async () => { throw new CoreHttpError(503, 'down') }) }))
    try {
      const req = { method: 'POST' as const, url: '/v1/me/profile', headers: headersA, payload: { profileId: PROFILE_B } }
      expect((await notFound.instance.inject(req)).statusCode).toBe(404)
      const gone = await ended.instance.inject(req)
      expect(gone.statusCode).toBe(403)
      expect(gone.json().code).toBe('FORBIDDEN_ROLE')
      expect((await down.instance.inject(req)).statusCode).toBe(502)
    } finally { await notFound.instance.close(); await ended.instance.close(); await down.instance.close() }
  })
})

describe('POST /v1/sites/:id/rollback', () => {
  it('copies an older version into a new one and queues a build', async () => {
    const [v1] = await db.insert(schema.siteVersions).values({ orgId: ORG_A, siteId: siteA, number: 1, document: draft('facade-a', 'Old headline') }).returning()
    await db.insert(schema.siteVersions).values({ orgId: ORG_A, siteId: siteA, number: 2, document: draft('facade-a', 'New headline') })
    await db.update(schema.sites).set({ status: 'live', publishedVersionId: v1.id }).where(eq(schema.sites.id, siteA))
    await db.insert(schema.organisationSnapshots).values({
      orgId: ORG_A, version: 1, active: true, profile: { name: 'Shop', phone: null, address: null, abn: null },
    }).onConflictDoNothing()
    const { instance, built } = appFor(makeCore())
    try {
      const res = await instance.inject({
        method: 'POST', url: `/v1/sites/${siteA}/rollback`,
        headers: { ...headersA, 'idempotency-key': 'rollback-ok' }, payload: { versionId: v1.id },
      })
      expect(res.statusCode, res.body).toBe(202)
      expect(res.json()).toMatchObject({ number: 3, status: 'queued' })
      expect(built).toEqual([res.json().versionId])

      const [copied] = await db.select().from(schema.siteVersions).where(eq(schema.siteVersions.id, res.json().versionId))
      expect(copied.document).toEqual(v1.document)
      expect(copied.buildStatus).toBe('queued')
      // History is append-only: the source version is untouched and the draft is not overwritten.
      const [site] = await db.select().from(schema.sites).where(eq(schema.sites.id, siteA))
      expect(site.draft).toEqual(draft('facade-a'))
    } finally { await instance.close() }
  })

  it('404 for another org\'s version, 422 for bad body, 403 for tradie', async () => {
    const { instance, built } = appFor(makeCore())
    const tradie = appFor(makeCore(), 'tradie')
    try {
      const foreign = await instance.inject({
        method: 'POST', url: `/v1/sites/${siteA}/rollback`,
        headers: { ...headersA, 'idempotency-key': 'rb-foreign' }, payload: { versionId: versionB },
      })
      expect(foreign.statusCode).toBe(404)
      expect((await instance.inject({ method: 'POST', url: `/v1/sites/${siteA}/rollback`, headers: headersA, payload: {} })).statusCode).toBe(422)
      expect((await instance.inject({
        method: 'POST', url: `/v1/sites/${siteB}/rollback`,
        headers: { ...headersA, 'idempotency-key': 'rb-siteb' }, payload: { versionId: versionB },
      })).statusCode).toBe(404)
      expect((await tradie.instance.inject({
        method: 'POST', url: `/v1/sites/${siteA}/rollback`,
        headers: { ...headersA, 'idempotency-key': 'rb-tradie' }, payload: { versionId: versionB },
      })).statusCode).toBe(403)
      expect(built).toEqual([])
    } finally { await instance.close(); await tradie.instance.close() }
  })
})

describe('POST /v1/templates/:id/checkout', () => {
  it('owner starts a core checkout and gets a URL back', async () => {
    const core = makeCore()
    const { instance } = appFor(core)
    try {
      const res = await instance.inject({ method: 'POST', url: '/v1/templates/harbour/checkout', headers: { ...headersA, 'idempotency-key': 'co-1' } })
      expect(res.statusCode, res.body).toBe(200)
      expect(res.json()).toEqual({ url: 'https://checkout.example.test/s/1' })
      expect(core.startPayment).toHaveBeenCalledWith(expect.objectContaining({
        purpose: 'template', orgId: ORG_A, templateId: 'harbour', amountCents: 4900, idempotencyKey: 'co-1',
        successUrl: expect.stringContaining(PANEL_ORIGIN), cancelUrl: expect.stringContaining(PANEL_ORIGIN),
      }))
    } finally { await instance.close() }
  })

  it('owner only; rejects free, unknown and already-owned templates; maps core outage', async () => {
    const core = makeCore()
    const manager = appFor(core, 'manager')
    const owner = appFor(core)
    try {
      expect((await manager.instance.inject({ method: 'POST', url: '/v1/templates/harbour/checkout', headers: headersA })).statusCode).toBe(403)
      expect((await owner.instance.inject({ method: 'POST', url: '/v1/templates/clean/checkout', headers: headersA })).statusCode).toBe(409)
      expect((await owner.instance.inject({ method: 'POST', url: '/v1/templates/nope/checkout', headers: headersA })).statusCode).toBe(404)
      expect(core.startPayment).not.toHaveBeenCalled()

      await setCache(ORG_A, { website: true, 'template:harbour': true })
      const owned = await owner.instance.inject({ method: 'POST', url: '/v1/templates/harbour/checkout', headers: headersA })
      expect(owned.statusCode).toBe(409)
      expect(core.startPayment).not.toHaveBeenCalled()
    } finally { await manager.instance.close(); await owner.instance.close() }

    await setCache(ORG_A, { website: true })
    const down = appFor(makeCore({ startPayment: vi.fn(async () => { throw new CoreHttpError(503, 'down') }) }))
    try {
      const res = await down.instance.inject({ method: 'POST', url: '/v1/templates/harbour/checkout', headers: headersA })
      expect(res.statusCode).toBe(502)
      expect(res.json().code).toBe('CORE_UNAVAILABLE')
    } finally { await down.instance.close() }
  })
})

describe('OpenAPI document', () => {
  it('uses real JSON Schemas and lists the Facade + new Native paths', async () => {
    const { instance } = appFor(makeCore())
    try {
      const doc = (await instance.inject('/docs/openapi.json')).json()
      expect(doc.components.schemas.MeResponse.properties.profiles).toBeTruthy()
      expect(doc.components.schemas.MeResponse.properties.plan.properties.website.type).toBe('boolean')
      expect(doc.components.schemas.CustomersPage.properties.items.type).toBe('array')
      for (const p of ['/v1/templates', '/v1/customers', '/v1/customers/{id}/jobs', '/v1/payments/summary', '/v1/reports', '/v1/quotes/nudge', '/v1/reviews/{id}/reply', '/v1/schedule', '/v1/jobs/{id}/assignment', '/v1/sites/{id}/rollback', '/v1/templates/{id}/checkout', '/v1/me/profile', '/v1/overview']) {
        expect(doc.paths[p], p).toBeTruthy()
      }
    } finally { await instance.close() }
  })
})
