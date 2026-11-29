import { sql } from 'drizzle-orm'
import type { DB } from '@tradiemate/business-db'
import { entitlementsCache } from '@tradiemate/business-db/schema'
import type { CoreApiClient } from '@tradiemate/contracts'
import { applyEvent } from './apply-event'

/**
 * reconcile (3am Brisbane, spec): với mỗi org trong cache, hỏi core version và
 * pull flags khi khác. Ghi qua apply-event (entitlements-pull) để giữ version check.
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
      // Org này lỗi thì bỏ qua, đêm sau thử lại.
    }
  }
  return { checked: orgs.length, pulled }
}

/**
 * cache-sweep (mỗi giờ, spec): đánh dấu cache cũ hơn 1h là stale bằng cách đẩy
 * fetchedAt về quá khứ xa, để request publish kế tiếp buộc pull lại từ core.
 */
export async function cacheSweep(db: DB): Promise<{ swept: number }> {
  const res = await db
    .update(entitlementsCache)
    .set({ fetchedAt: new Date(0) })
    .where(sql`${entitlementsCache.fetchedAt} < now() - interval '1 hour'`)
    .returning({ orgId: entitlementsCache.orgId })
  return { swept: res.length }
}
