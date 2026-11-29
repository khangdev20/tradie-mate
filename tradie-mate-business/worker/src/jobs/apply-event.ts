import { sql } from 'drizzle-orm'
import type { DB } from '@tradiemate/business-db'
import { entitlementsCache, eventInbox } from '@tradiemate/business-db/schema'
import type { ApplyEventJob, OrgEntitlements } from '@tradiemate/contracts'

/**
 * apply-event (ADR-0009 / spec):
 *  - core-event: ghi event_inbox idempotent theo event id (id đã có → bỏ qua).
 *    entitlements.changed → upsert entitlements_cache KHI version cao hơn.
 *    (document.*, review.added → trigger build-site: để bước 6 khi build chạy thật.)
 *  - entitlements-pull (từ API khi pull flags tươi): upsert cache theo version.
 *
 * Chỉ worker ghi entitlements_cache và event_inbox.
 */

async function upsertCache(
  db: DB,
  orgId: string,
  version: number,
  flags: OrgEntitlements['flags'],
): Promise<void> {
  // Upsert chỉ khi version đến CAO HƠN version đang lưu (version-gated).
  await db
    .insert(entitlementsCache)
    .values({ orgId, version, flags, fetchedAt: new Date() })
    .onConflictDoUpdate({
      target: entitlementsCache.orgId,
      set: { version, flags, fetchedAt: new Date() },
      setWhere: sql`${entitlementsCache.version} < ${version}`,
    })
}

export type ApplyEventResult = { applied: boolean; reason?: string }

export async function applyEvent(db: DB, job: ApplyEventJob): Promise<ApplyEventResult> {
  if (job.kind === 'entitlements-pull') {
    await upsertCache(db, job.orgId, job.version, job.flags)
    return { applied: true }
  }

  const event = job.raw
  // Idempotent theo event id: id đã có thì bỏ qua toàn bộ.
  const inserted = await db
    .insert(eventInbox)
    .values({
      eventId: event.id,
      orgId: event.orgId,
      version: event.version,
      type: event.type,
      payload: event as unknown as Record<string, unknown>,
    })
    .onConflictDoNothing({ target: eventInbox.eventId })
    .returning({ eventId: eventInbox.eventId })

  if (inserted.length === 0) {
    return { applied: false, reason: 'duplicate event id' }
  }

  if (event.type === 'entitlements.changed') {
    await upsertCache(db, event.orgId, event.version, event.flags)
  }
  // Type khác được lưu và bỏ qua ở init (spec). document.*/review.added sẽ
  // trigger build-site khi build chạy thật (bước 6).
  return { applied: true }
}
