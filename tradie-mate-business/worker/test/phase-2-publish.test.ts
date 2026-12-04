import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { assertBusinessRole, recordSiteBuild, type DB } from '@tradiemate/business-db'
import * as schema from '@tradiemate/business-db/schema'
import { tenantSql, withTenant } from '@tradiemate/contracts/tenant-db'
import { unsupportedCoreFacade, type BuildSiteJob, type StorefrontSnapshot } from '@tradiemate/contracts'
import type { PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { applyEvent } from '../src/jobs/apply-event'
import { reconcile, requeueBuilds, type ReconcileProgress } from '../src/jobs/reconcile'

const ownerUrl = process.env.BUSINESS_OWNER_TEST_DATABASE_URL ?? process.env.TEST_DATABASE_URL
const workerUrl = process.env.BUSINESS_WORKER_TEST_DATABASE_URL
const orgId = randomUUID()
const siteId = randomUUID()
const templateId = 'worker-storefront-fixture'
const slug = `worker-${siteId.slice(0, 8)}`
const hero = { id: 'hero', type: 'hero' as const, variant: 'clean', hidden: false }
const document = {
  schemaVersion: 2 as const, slug, templateId, layout: [hero],
  themeOverrides: {}, content: { hero: { headline: 'Published headline', showCallButton: true } },
}
const profile = { name: 'Fixture & Co', phone: '+61755550123', address: '10 Public St', abn: '12345678901' }
const initial: StorefrontSnapshot = { orgId, version: 1, active: true, publicationEpoch: 0, profile, flags: { website: true } }

describe.skipIf(!ownerUrl || !workerUrl)('ADR-0041 storefront worker and static build', () => {
  let owner: DB
  let worker: DB
  let ownerConnection: ReturnType<typeof postgres>
  let workerConnection: ReturnType<typeof postgres>
  let buildSite: typeof import('../src/jobs/build-site.js').buildSite

  beforeAll(async () => {
    if (new URL(ownerUrl!).hostname !== '127.0.0.1' || new URL(workerUrl!).hostname !== '127.0.0.1') {
      throw new Error('Use disposable loopback fixtures')
    }
    ownerConnection = postgres(ownerUrl!, { prepare: false })
    workerConnection = postgres(workerUrl!, { prepare: false })
    owner = drizzle(ownerConnection, { schema })
    worker = drizzle(tenantSql(workerConnection), { schema })
    await assertBusinessRole(worker, 'tm_business_worker')
    vi.stubEnv('BUSINESS_DATABASE_URL', workerUrl!)
    vi.stubEnv('BUSINESS_REDIS_URL', 'redis://127.0.0.1:6379')
    vi.stubEnv('CORE_API_URL', 'http://127.0.0.1:3000')
    vi.stubEnv('INTERNAL_SERVICE_TOKEN', 'fixture-only-service-token-with-32-chars')
    vi.stubEnv('R2_ACCOUNT_ID', 'fixture')
    vi.stubEnv('R2_ACCESS_KEY_ID', 'fixture')
    vi.stubEnv('R2_SECRET_ACCESS_KEY', 'fixture')
    vi.stubEnv('R2_BUCKET', 'private-fixture')
    vi.stubEnv('SITE_BASE_DOMAIN', 'tradiemate.site')
    ;({ buildSite } = await import('../src/jobs/build-site.js'))
    await owner.insert(schema.templates).values({
      id: templateId, name: 'Fixture', status: 'live',
      preset: { templateId, sections: [hero], theme: { brandColor: '#285A3B', buttonShape: 'rounded', stickyCallBar: false } },
    }).onConflictDoNothing()
    await owner.insert(schema.sites).values({ orgId, id: siteId, slug, templateId, draft: document })
  })

  afterAll(async () => {
    vi.unstubAllEnvs()
    await owner?.delete(schema.sites).where(eq(schema.sites.id, siteId))
    await owner?.delete(schema.eventInbox).where(eq(schema.eventInbox.orgId, orgId))
    await owner?.delete(schema.entitlementsCache).where(eq(schema.entitlementsCache.orgId, orgId))
    await owner?.delete(schema.organisationSnapshots).where(eq(schema.organisationSnapshots.orgId, orgId))
    await ownerConnection?.end()
    await workerConnection?.end()
  })

  function storage(send: (command: PutObjectCommand) => Promise<unknown>) {
    return { send } as unknown as S3Client
  }

  it('rolls back inbox insertion when the entitlement projection cannot be written', async () => {
    const id = randomUUID()
    await ownerConnection`alter table entitlements_cache add constraint phase2_fixture_reject check (version <> 9876)`
    try {
      await expect(applyEvent(worker, { kind: 'core-event', raw: {
        id, orgId, version: 9876, occurredAt: new Date().toISOString(), type: 'entitlements.changed', flags: { website: true },
      } })).rejects.toThrow()
      expect(await owner.select().from(schema.eventInbox).where(eq(schema.eventInbox.eventId, id))).toEqual([])
    } finally {
      await ownerConnection`alter table entitlements_cache drop constraint phase2_fixture_reject`
    }
  })

  it('resumes an interrupted directory page and corrects stale flags at the same version', async () => {
    const missing = randomUUID()
    const directory = vi.fn<NonNullable<Parameters<typeof reconcile>[1]['listActiveOrgs']>>()
      .mockResolvedValueOnce({ items: [{ id: orgId, version: 1 }], nextCursor: orgId })
      .mockRejectedValueOnce(new Error('Directory unavailable'))
      .mockResolvedValueOnce({ items: [{ id: missing, version: 1 }], nextCursor: null })
    const snapshots = vi.fn(async (id: string) => {
      if (id !== missing && id !== orgId) throw new Error('Other fixture')
      return { ...initial, orgId: id }
    })
    try {
      await owner.insert(schema.entitlementsCache).values({
        orgId, version: 1, flags: { website: false }, fetchedAt: new Date(0),
      })
      const client = { ...unsupportedCoreFacade(), listActiveOrgs: directory, getStorefrontSnapshot: snapshots,
        async getOrgEntitlements() { throw new Error('Unused') },
        async createJobFromEnquiry() { throw new Error('Unused') },
        async startPayment() { throw new Error('Unused') },
        async sendSms() { throw new Error('Unused') },
      }
      let progress: ReconcileProgress | undefined
      const save = async (value: ReconcileProgress) => { progress = value }
      await expect(reconcile(worker, client, undefined, { save })).rejects.toThrow('Directory unavailable')
      expect(progress).toEqual({ stage: 'directory', cursor: orgId })
      const [cache] = await owner.select().from(schema.entitlementsCache).where(eq(schema.entitlementsCache.orgId, orgId))
      expect(cache.flags).toEqual({ website: true })
      const result = await reconcile(worker, client, undefined, { progress, save })
      expect(result.pulled).toBeGreaterThanOrEqual(1)
      expect(directory).toHaveBeenLastCalledWith(orgId)
      expect(await owner.select().from(schema.organisationSnapshots).where(eq(schema.organisationSnapshots.orgId, missing))).toHaveLength(1)
    } finally {
      await owner.delete(schema.entitlementsCache).where(eq(schema.entitlementsCache.orgId, missing))
      await owner.delete(schema.organisationSnapshots).where(eq(schema.organisationSnapshots.orgId, missing))
    }
  })

  it('builds published contact data in Astro, survives a lost enqueue, and fences an old build during suspension', async () => {
    await applyEvent(worker, { kind: 'snapshot-pull', snapshot: initial })
    const first = await withTenant(orgId, () => worker.transaction(async (tx) => {
      await tx.select({ id: schema.sites.id }).from(schema.sites).where(eq(schema.sites.id, siteId)).for('update')
      return recordSiteBuild(tx, { orgId, siteId, document, lifecycleVersion: 1, publicationEpoch: 0 })
    }))
    const objects = new Map<string, string>()
    const result = await buildSite(worker, storage(async ({ input }) => {
      objects.set(input.Key!, String(input.Body))
      return {}
    }), first)
    expect(result.published).toBe(true)
    const html = objects.get(`sites/${siteId}/v1/index.html`)!
    expect(html).toContain('tel:+61755550123')
    expect(html).toContain('10 Public St')
    expect(html).toContain('ABN 12345678901')
    expect(html).toMatch(/<label\b[^>]*\bfor="enquiry-phone"/)
    expect(html).toContain('aria-live="polite"')

    await owner.update(schema.sites).set({ draft: { ...document, content: { hero: { headline: 'Draft content', showCallButton: false } } } })
      .where(eq(schema.sites.id, siteId))
    const updated = { ...initial, version: 2, profile: { ...profile, phone: '+61755550456' } }
    await expect(applyEvent(worker, { kind: 'snapshot-pull', snapshot: updated }, async () => { throw new Error('Queue offline') }))
      .rejects.toThrow('Queue offline')
    const pending: BuildSiteJob[] = []
    await requeueBuilds(worker, async (job) => { pending.push(job) })
    const rebuild = pending.find((job) => job.siteId === siteId)!
    expect(rebuild).toBeDefined()
    let suspended = false
    const inFlight = await buildSite(worker, storage(async ({ input }) => {
      if (input.Key?.endsWith('index.html')) {
        expect(String(input.Body)).toContain('tel:+61755550456')
        expect(String(input.Body)).not.toContain('Draft content')
      }
      if (!suspended) {
        suspended = true
        await applyEvent(worker, { kind: 'core-event', raw: {
          id: randomUUID(), orgId, version: 3, occurredAt: new Date().toISOString(),
          type: 'organization.suspended', active: false, profile, publicationEpoch: 1,
        } })
      }
      return {}
    }), rebuild)
    expect(inFlight.published).toBe(false)
    await applyEvent(worker, { kind: 'snapshot-pull', snapshot: updated })
    await applyEvent(worker, { kind: 'snapshot-pull', snapshot: { ...updated, version: 4, publicationEpoch: 1 } })
    const [site] = await owner.select().from(schema.sites).where(eq(schema.sites.id, siteId))
    expect(site).toMatchObject({ status: 'suspended', desiredVersionId: null, publishedVersionId: null })
    expect(site.draft.content.hero?.headline).toBe('Draft content')
  }, 45_000)
})
