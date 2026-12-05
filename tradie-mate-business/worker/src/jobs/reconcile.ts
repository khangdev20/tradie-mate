import { eq, sql } from 'drizzle-orm'
import type { DB } from '@tradiemate/business-db'
import { entitlementsCache, organisationSnapshots } from '@tradiemate/business-db/schema'
import type { BuildSiteJob, CoreApiClient } from '@tradiemate/contracts'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import { applyEvent } from './apply-event'

async function knownOrgs(db: DB, cursor: string | null) {
  return db.execute<{ org_id: string }>(sql`select * from app_private.known_orgs(${cursor}::uuid)`)
}

export type ReconcileProgress = { stage: 'directory' | 'known'; cursor: string | null }
export type ReconcileCheckpoint = {
  progress?: ReconcileProgress
  save: (progress: ReconcileProgress) => Promise<void>
}

export async function reconcile(
  db: DB,
  core: CoreApiClient,
  enqueue?: (job: BuildSiteJob) => Promise<void>,
  checkpoint?: ReconcileCheckpoint,
) {
  if (!core.listActiveOrgs || !core.getStorefrontSnapshot) throw new Error('Core storefront directory is unavailable')
  const readSnapshot = core.getStorefrontSnapshot
  const seen = new Set<string>()
  let pulled = 0
  let failures = 0

  async function pull(orgId: string, version?: number) {
    if (seen.has(orgId)) return
    seen.add(orgId)
    try {
      const fresh = await withTenant(orgId, async () => {
        const [ent] = await db.select().from(entitlementsCache).where(eq(entitlementsCache.orgId, orgId))
        const [lifecycle] = await db.select().from(organisationSnapshots).where(eq(organisationSnapshots.orgId, orgId))
        const recent = (date: Date) => Date.now() - date.getTime() < 60 * 60_000
        return version !== undefined && ent && lifecycle && ent.version === version && lifecycle.version === version
          && recent(ent.fetchedAt) && recent(lifecycle.fetchedAt)
      })
      if (fresh) return
      await applyEvent(db, { kind: 'snapshot-pull', snapshot: await readSnapshot(orgId) }, enqueue)
      pulled += 1
    } catch (error) {
      failures += 1
      console.warn('Storefront reconciliation failed', { orgId, status: error instanceof Error ? error.name : 'UnknownError' })
    }
  }

  let cursor = checkpoint?.progress?.cursor ?? null
  if (checkpoint?.progress?.stage !== 'known') {
    do {
      const page = await core.listActiveOrgs(cursor ?? undefined)
      for (let i = 0; i < page.items.length; i += 4) {
        await Promise.all(page.items.slice(i, i + 4).map((org) => pull(org.id, org.version)))
      }
      cursor = page.nextCursor
      await checkpoint?.save(cursor ? { stage: 'directory', cursor } : { stage: 'known', cursor: null })
    } while (cursor)
  }

  do {
    const page = await knownOrgs(db, cursor)
    for (let i = 0; i < page.length; i += 4) {
      await Promise.all(page.slice(i, i + 4).map(({ org_id }) => pull(org_id)))
    }
    cursor = page.length === 100 ? page[page.length - 1].org_id : null
    if (cursor) await checkpoint?.save({ stage: 'known', cursor })
  } while (cursor)
  return { checked: seen.size, pulled, failures }
}

export async function requeueBuilds(db: DB, enqueue: (job: BuildSiteJob) => Promise<void>) {
  const rows = await db.execute<{ org_id: string; site_id: string; version_id: string; version_number: number }>(
    sql`select * from app_private.pending_builds()`,
  )
  await Promise.all(rows.map((row) => enqueue({
    orgId: row.org_id, siteId: row.site_id, versionId: row.version_id, versionNumber: row.version_number,
  })))
  return { queued: rows.length }
}
