import { sql } from 'drizzle-orm'
import type { DB } from '@tradiemate/business-db'
import { entitlementsCache } from '@tradiemate/business-db/schema'
import type { CoreApiClient } from '@tradiemate/contracts'
import { applyEvent } from './apply-event'

/**
 * reconcile (3 am Brisbane time, spec): check the core version for each cached org and
 * fetch flags if the versions differ. Write via apply-event (entitlements-pull) to keep the version check.
 */
export async function reconcile(db: DB, core: CoreApiClient): Promise<{ checked: number; pulled: number }> {
  const orgs = await db.select({ orgId: entitlementsCache.orgId, version: entitlementsCache.version }).from(entitlementsCache)
  let pulled = 0
  for (const { orgId, version } of orgs) {
    try {
      const ent = await core.getOrgEntitlements(orgId)
      if (ent.version !== version) {
        await applyEvent(db, { kind: 'entitlements-pull', orgId, version: ent.version, flags: ent.flags })
        pulled += 1
      }
    } catch {
      // Skip this org on error and retry the next night.
    }
  }
  return { checked: orgs.length, pulled }
}

/**
 * cache-sweep (hourly, spec): mark cache entries older than 1 hour as stale by backdating
 * fetchedAt far enough to force the next publish request to fetch from core.
 */
export async function cacheSweep(db: DB): Promise<{ swept: number }> {
  const res = await db
    .update(entitlementsCache)
    .set({ fetchedAt: new Date(0) })
    .where(sql`${entitlementsCache.fetchedAt} < now() - interval '1 hour'`)
    .returning({ orgId: entitlementsCache.orgId })
  return { swept: res.length }
}
