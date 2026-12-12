import { createHmac, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer, get } from 'node:http'
import { Readable } from 'node:stream'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import type { FastifyInstance } from 'fastify'
import Redis from 'ioredis'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { assertBusinessRole, type DB } from '@tradiemate/business-db'
import * as schema from '@tradiemate/business-db/schema'
import { unsupportedCoreFacade, type CoreApiClient } from '@tradiemate/contracts'
import { tenantSql } from '@tradiemate/contracts/tenant-db'
import { buildApp } from '../app'
import { createStorefrontLimit } from '../lib/storefront-rate-limit'
import { createRequestHandler } from '../request-handler'

const ownerUrl = process.env.BUSINESS_OWNER_TEST_DATABASE_URL ?? process.env.TEST_DATABASE_URL
const restrictedUrl = process.env.BUSINESS_RUNTIME_TEST_DATABASE_URL
const redisUrl = process.env.BUSINESS_TEST_REDIS_URL

describe.skipIf(!restrictedUrl || !ownerUrl || !redisUrl)('ADR-0041 Business runtime', () => {
  let ownerClient: ReturnType<typeof postgres>
  let runtimeClient: ReturnType<typeof postgres>
  let owner: DB
  let runtime: DB
  let redis: Redis
  let peerRedis: Redis
  let a: FastifyInstance
  let b: FastifyInstance
  let trusted: FastifyInstance
  let active = true
  let epoch = 0
  let coreUnavailable = false
  let failRedis = false
  const orgId = randomUUID()
  const otherOrgId = randomUUID()
  const profileId = randomUUID()
  const siteId = randomUUID()
  const secondSiteId = randomUUID()
  const slug = `phase2-${siteId.slice(0, 8)}`
  const secondSlug = `phase2-${secondSiteId.slice(0, 8)}`
  const host = `${slug}.tradiemate.site`
  const otherHost = `${secondSlug}.tradiemate.site`
  const customHost = `${slug}.example.test`
  const templateId = 'rls-storefront-fixture'
  const jobId = randomUUID()
  const customerId = randomUUID()
  const createJob = vi.fn<CoreApiClient['createJobFromEnquiry']>()
  const form = { name: 'Contact fixture', phone: '0400555555', message: 'Please quote', source: 'search' as const }
  const core: CoreApiClient = {
    ...unsupportedCoreFacade(),
    async getOrgEntitlements() { return { orgId, version: 1, flags: { website: true } } },
    async getStorefrontStatus() {
      if (coreUnavailable) throw new Error('Core unavailable')
      return { active, publicationEpoch: epoch }
    },
    createJobFromEnquiry: createJob,
    async sendSms() { throw new Error('Unused') },
    async startPayment() { throw new Error('Unused') },
  }

  beforeAll(async () => {
    if (new URL(ownerUrl!).hostname !== '127.0.0.1' || new URL(restrictedUrl!).hostname !== '127.0.0.1') {
      throw new Error('Use disposable loopback fixtures')
    }
    ownerClient = postgres(ownerUrl!, { prepare: false })
    runtimeClient = postgres(restrictedUrl!, { prepare: false, max: 1 })
    owner = drizzle(ownerClient, { schema })
    runtime = drizzle(tenantSql(runtimeClient), { schema })
    await assertBusinessRole(runtime, 'tm_business_runtime')
    redis = new Redis(redisUrl!)
    peerRedis = new Redis(redisUrl!)
    await owner.insert(schema.templates).values({
      id: templateId, name: 'Fixture', status: 'live',
      preset: { templateId, sections: [], theme: { brandColor: '#285A3B', buttonShape: 'rounded', stickyCallBar: false } },
    }).onConflictDoNothing()
    for (const item of [
      { site: siteId, slug, org: orgId }, { site: secondSiteId, slug: secondSlug, org: otherOrgId },
    ]) {
      const document = { schemaVersion: 2 as const, slug: item.slug, templateId, layout: [], content: {}, themeOverrides: {} }
      await owner.insert(schema.sites).values({ id: item.site, slug: item.slug, orgId: item.org, templateId, draft: document })
      const [version] = await owner.insert(schema.siteVersions).values({
        orgId: item.org, siteId: item.site, number: 1, document, buildStatus: 'succeeded', r2Prefix: `fixture/${item.site}/`,
      }).returning()
      await owner.update(schema.sites).set({ status: 'live', publishedVersionId: version.id }).where(eq(schema.sites.id, item.site))
    }
    await owner.insert(schema.customDomains).values({
      orgId, siteId, hostname: customHost, status: 'active', verificationToken: 'fixture-domain',
    })
    await owner.insert(schema.entitlementsCache).values({ orgId, flags: { website: true }, version: 0 })

    function instance(connection: Redis, trustedProxies?: string[]) {
      const check = createStorefrontLimit(connection, 'fixture-key-shared-between-instances')
      return buildApp({
        db: runtime, core, trustedProxies, logger: false, panelOrigin: 'https://panel.example.test',
        verifier: { async verify() {
          return { outcome: 'verified', profileChanged: false,
            session: { orgId, profileId, accountId: orgId, role: 'owner', expiresAt: new Date(Date.now() + 60_000).toISOString() } }
        } },
        publicLimit(...args) {
          if (failRedis) return Promise.reject(new Error('Redis unavailable'))
          return check(...args)
        },
        async readPublishedObject() {
          return { body: Readable.from('<main><h1>Public site</h1></main>'), contentType: 'text/html' }
        },
      })
    }
    a = instance(redis)
    b = instance(peerRedis)
    trusted = instance(peerRedis, ['127.0.0.1'])
  })

  afterAll(async () => {
    await a?.close()
    await b?.close()
    await trusted?.close()
    await owner?.delete(schema.sites).where(eq(schema.sites.id, siteId))
    await owner?.delete(schema.sites).where(eq(schema.sites.id, secondSiteId))
    await owner?.delete(schema.entitlementsCache).where(eq(schema.entitlementsCache.orgId, orgId))
    await ownerClient?.end()
    await runtimeClient?.end()
    redis?.disconnect()
    peerRedis?.disconnect()
  })

  function submit(app: FastifyInstance, index: number, hostname = host, ip = '192.0.2.1') {
    return app.inject({
      method: 'POST', url: '/public/enquiries', remoteAddress: ip,
      headers: { host: hostname, 'x-forwarded-for': `198.51.100.${index + 1}` },
      payload: { ...form, visitorHash: `visitor-hash-${index}` },
    })
  }

  it('serves the Panel and storefront on one socket with separate host routing', async () => {
    const options = {
      db: runtime, core, logger: false, trustedProxies: ['127.0.0.1'],
      verifier: { async verify(): Promise<never> { throw new Error('Unused') } },
    }
    const panelApi = buildApp({ ...options, surface: 'panel' })
    const storefront = buildApp({
      ...options,
      surface: 'storefront',
      async readPublishedObject(key) {
        if (!key.endsWith('/index.html')) return null
        return { body: Readable.from('<main><h1>Published fixture</h1></main>'), contentType: 'text/html' }
      },
    })
    const server = createServer(createRequestHandler({
      panelHostname: 'panel.example.test',
      trustedProxies: options.trustedProxies,
      panelApi: panelApi.routing,
      storefront: storefront.routing,
      async renderPanel(_request, response) { response.end('Next.js Panel') },
    }))

    try {
      await Promise.all([panelApi.ready(), storefront.ready()])
      server.listen(0, '127.0.0.1')
      await once(server, 'listening')
      const address = server.address()
      if (!address || typeof address === 'string') throw new Error('Expected HTTP socket')

      const read = (hostname: string, path: string, forwardedHost?: string) => new Promise<{ status: number; body: string }>((resolve, reject) => {
        const headers = { Host: hostname, ...(forwardedHost ? { 'X-Forwarded-Host': forwardedHost } : {}) }
        get({ host: '127.0.0.1', port: address.port, path, headers }, (response) => {
          let body = ''
          response.setEncoding('utf8')
          response.on('data', (chunk) => { body += chunk })
          response.on('error', reject)
          response.on('end', () => resolve({ status: response.statusCode ?? 0, body }))
        }).on('error', reject)
      })

      expect(await read('panel.example.test', '/')).toEqual({ status: 200, body: 'Next.js Panel' })
      expect(await read('panel.example.test', '/v1/me')).toMatchObject({ status: 401 })
      expect(await read(customHost, '/')).toEqual({ status: 200, body: '<main><h1>Published fixture</h1></main>' })
      expect(await read(customHost, '/v1/me')).toMatchObject({ status: 404 })
      expect(await read('origin.example.test', '/', `proxy.example.test, ${customHost}`)).toMatchObject({ status: 200 })
      expect(await read('panel.example.test', '/v1/me', customHost)).toMatchObject({ status: 404 })
      expect(await read('unverified.example.test', '/')).toMatchObject({ status: 404 })
    } finally {
      if (server.listening) {
        const closed = once(server, 'close')
        server.close()
        await closed
      }
      await Promise.all([panelApi.close(), storefront.close()])
    }
  })

  it('isolates reads and writes under a real role, including scoped child records and socket reuse', async () => {
    expect(await runtimeClient`select id from sites`).toEqual([])
    await runtimeClient.begin(async (tx) => {
      await tx`select set_config('app.current_org_id', ${orgId}, true)`
      expect(await tx`select id from sites`).toEqual([{ id: siteId }])
      expect(await tx`update sites set updated_at = now() returning id`).toEqual([{ id: siteId }])
      expect(await tx`select site_id from site_versions`).toEqual([{ site_id: siteId }])
      expect(await tx`delete from custom_domains returning hostname`).toEqual([{ hostname: customHost }])
      await tx`insert into custom_domains (org_id, site_id, hostname, status, verification_token)
        values (${orgId}, ${siteId}, ${customHost}, 'active', 'fixture-domain')`
    })
    expect(await runtimeClient`select id from site_versions`).toEqual([])
    await expect(runtimeClient.begin(async (tx) => {
      await tx`select set_config('app.current_org_id', ${orgId}, true)`
      await tx`update sites set org_id = ${otherOrgId}`
    })).rejects.toMatchObject({ code: '42501' })
    expect(await runtimeClient`select id from sites`).toEqual([])
    await expect(runtimeClient`select * from app_private.known_orgs(null)`).rejects.toMatchObject({ code: '42501' })
  })

  it('serves only verified live hosts and fails closed through missed suspension and reactivation', async () => {
    for (const hostname of [host, customHost]) {
      const response = await a.inject({ url: '/', headers: { host: hostname } })
      expect(response.statusCode).toBe(200)
      expect(response.headers['cache-control']).toContain('no-store')
    }
    const forged = await a.inject({ url: '/', headers: { host: `${slug}.unverified.test`, 'x-forwarded-host': host } })
    expect(forged.statusCode).toBe(404)
    active = false
    const unavailable = await a.inject({ url: '/', headers: { host: customHost } })
    expect(unavailable.statusCode).toBe(404)
    expect(unavailable.body).toContain('<main><h1>Site unavailable</h1>')
    expect(unavailable.body).not.toContain('<form')
    expect((await submit(a, 0, customHost, '192.0.2.2')).statusCode).toBe(404)
    active = true
    epoch = 1
    expect((await a.inject({ url: '/assets/site.css', headers: { host } })).statusCode).toBe(404)
    epoch = 0
    coreUnavailable = true
    expect((await a.inject({ url: '/', headers: { host } })).statusCode).toBe(503)
    expect((await submit(a, 1, host, '192.0.2.2')).statusCode).toBe(503)
    coreUnavailable = false
  })

  it('shares Redis limits across instances and ignores untrusted IP headers and visitor IDs', async () => {
    for (let i = 0; i < 5; i++) expect((await submit(i % 2 ? a : b, i)).statusCode).toBe(200)
    const sixth = await submit(b, 5)
    expect(sixth.statusCode).toBe(429)
    expect(Number(sixth.headers['retry-after'])).toBeGreaterThan(0)
    expect(Number(sixth.headers['retry-after'])).toBeLessThanOrEqual(3600)
    expect((await submit(b, 6, otherHost)).statusCode).toBe(200)
    failRedis = true
    expect((await submit(a, 7, host, '192.0.2.3')).statusCode).toBe(503)
    failRedis = false
    expect((await a.inject({ method: 'POST', url: '/public/enquiries', headers: { host, origin: `https://${otherHost}` },
      payload: { ...form, hostname: otherHost },
    })).statusCode).toBe(422)
    expect(await owner.select().from(schema.enquiries).where(eq(schema.enquiries.orgId, orgId))).toHaveLength(5)
  })

  it('uses the trusted proxy client IP and releases expired Redis counters', async () => {
    const ip = '192.0.2.40'
    const call = (clientIp: string) => trusted.inject({
      method: 'POST', url: '/public/enquiries', remoteAddress: '127.0.0.1',
      headers: { host: 'internal.invalid', 'x-forwarded-host': host, 'x-forwarded-for': clientIp },
      payload: form,
    })
    for (let index = 0; index < 5; index++) expect((await call(ip)).statusCode).toBe(200)
    expect((await call(ip)).statusCode).toBe(429)
    expect((await call('192.0.2.41')).statusCode).toBe(200)
    const hash = createHmac('sha256', 'fixture-key-shared-between-instances').update(ip).digest('hex')
    const key = `storefront-rate:enquiry:${siteId}:${hash}`
    expect(await redis.pttl(key)).toBeGreaterThan(0)
    await redis.pexpire(key, 10)
    await vi.waitFor(async () => expect(await redis.exists(key)).toBe(0))
    expect((await call(ip)).statusCode).toBe(200)
  })

  it('completes a lost Core response with stable mapping and preserves the source channel', async () => {
    const [lead, otherLead] = await owner.insert(schema.enquiries).values([
      { orgId, siteId, ...form }, { orgId, siteId, ...form },
    ]).returning()
    createJob.mockRejectedValueOnce(new Error('Lost response after commit')).mockResolvedValue({ customerId, jobId })
    const key = randomUUID()
    const accept = (id = lead.id, inputKey = key) => a.inject({
      method: 'POST', url: `/v1/enquiries/${id}/accept`, headers: {
        cookie: 'fixture=1', origin: 'https://panel.example.test', 'x-expected-profile-id': profileId,
        'idempotency-key': inputKey,
      },
    })
    expect((await accept()).statusCode).toBe(502)
    const responses = await Promise.all([accept(), accept(), accept(lead.id, randomUUID())])
    for (const response of responses) expect(response.json()).toEqual({ status: 'booked', customerId, jobId })
    expect((await accept(otherLead.id)).statusCode).toBe(409)
    expect(createJob).toHaveBeenCalledWith(expect.objectContaining({ enquiryId: lead.id, sourceChannel: 'search' }))
  })
})
