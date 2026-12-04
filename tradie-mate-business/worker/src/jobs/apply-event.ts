import { and, eq, sql } from 'drizzle-orm'
import { recordSiteBuild, type BusinessTransaction, type DB } from '@tradiemate/business-db'
import { entitlementsCache, eventInbox, organisationSnapshots, sites, siteVersions } from '@tradiemate/business-db/schema'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import type { ApplyEventJob, BuildSiteJob, OrgEntitlements, StorefrontSnapshot } from '@tradiemate/contracts'

async function upsertCache(tx: BusinessTransaction, ent: OrgEntitlements, authoritative = false) {
  const { orgId, version, flags } = ent
  const fetchedAt = new Date()
  await tx.insert(entitlementsCache).values({ orgId, version, flags, fetchedAt }).onConflictDoUpdate({
    target: entitlementsCache.orgId,
    set: { version, flags, fetchedAt },
    setWhere: authoritative ? sql`${entitlementsCache.version} <= ${version}` : sql`${entitlementsCache.version} < ${version}`,
  })
}

export type ApplyEventResult = { applied: boolean; reason?: string }
type Lifecycle = Omit<StorefrontSnapshot, 'flags'>

export async function applyLifecycle(
  tx: BusinessTransaction,
  lifecycle: Lifecycle,
  authoritative: boolean,
): Promise<BuildSiteJob[]> {
  const { orgId, version, active, profile } = lifecycle
  // Serialise initial insert too. The same lock is used by publish and finalisation.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${'storefront:' + orgId}, 0))`)
  const [previous] = await tx.select().from(organisationSnapshots).where(eq(organisationSnapshots.orgId, orgId))
  if (previous && (version < previous.version || (version === previous.version && !authoritative))) return []

  const changed = !previous || previous.active !== active
    || Object.keys(profile).some((key) => profile[key as keyof typeof profile] !== previous.profile[key as keyof typeof profile])
  const next = { ...lifecycle, fetchedAt: new Date() }
  await tx.insert(organisationSnapshots).values(next).onConflictDoUpdate({
    target: organisationSnapshots.orgId,
    set: next,
  })

  if (!active || (previous && lifecycle.publicationEpoch > previous.publicationEpoch)) {
    await tx.update(sites).set({ status: 'suspended', desiredVersionId: null, publishedVersionId: null })
      .where(and(eq(sites.orgId, orgId), sql`${sites.status} <> 'archived'`))
    return []
  }
  if (!changed && (!previous || previous.version === version)) return []

  const live = await tx.select({ id: sites.id, published: sites.publishedVersionId, desired: sites.desiredVersionId })
    .from(sites).where(and(eq(sites.orgId, orgId), sql`${sites.status} IN ('live', 'draft')`))
    .orderBy(sites.id).for('update')
  const builds: BuildSiteJob[] = []
  for (const site of live) {
    if (!changed && !site.desired) continue
    const baseVersion = site.published ?? site.desired
    if (!baseVersion) continue
    const [base] = await tx.select({ document: siteVersions.document }).from(siteVersions)
      .where(and(eq(siteVersions.orgId, orgId), eq(siteVersions.siteId, site.id), eq(siteVersions.id, baseVersion)))
    if (!base) continue
    builds.push(await recordSiteBuild(tx, {
      orgId, siteId: site.id, document: base.document, lifecycleVersion: next.version, publicationEpoch: lifecycle.publicationEpoch,
    }))
  }
  return builds
}

export async function applyEvent(
  db: DB,
  job: ApplyEventJob,
  enqueue?: (build: BuildSiteJob) => Promise<void>,
): Promise<ApplyEventResult> {
  const orgId = job.kind === 'core-event' ? job.raw.orgId : job.kind === 'snapshot-pull' ? job.snapshot.orgId : job.orgId
  const { result, builds } = await withTenant(orgId, () => db.transaction(async (tx) => {
    let builds: BuildSiteJob[] = []
    if (job.kind === 'entitlements-pull') {
      await upsertCache(tx, job)
    } else if (job.kind === 'snapshot-pull') {
      await upsertCache(tx, job.snapshot, true)
      const { flags: _flags, ...lifecycle } = job.snapshot
      builds = await applyLifecycle(tx, lifecycle, true)
    } else {
      const event = job.raw
      const inserted = await tx.insert(eventInbox).values({
        eventId: event.id, orgId: event.orgId, version: event.version, type: event.type, payload: event, appliedAt: new Date(),
      }).onConflictDoNothing({ target: eventInbox.eventId }).returning({ eventId: eventInbox.eventId })

      if (!inserted.length) return { result: { applied: false, reason: 'duplicate event id' }, builds }
      if (event.type === 'entitlements.changed') await upsertCache(tx, event)
      if (event.type === 'organization.updated' || event.type === 'organization.suspended') {
        builds = await applyLifecycle(tx, { orgId, version: event.version, publicationEpoch: event.publicationEpoch, active: event.active, profile: event.profile }, false)
      }
    }
    return { result: { applied: true }, builds }
  }))
  if (enqueue) await Promise.all(builds.map(enqueue))
  return result
}
