import { sql } from 'drizzle-orm'
import type { DB } from '@tradiemate/business-db'
import { entitlementsCache, eventInbox } from '@tradiemate/business-db/schema'
import type { ApplyEventJob, OrgEntitlements } from '@tradiemate/contracts'

/**
 * apply-event (ADR-0009 / spec):
 *  - core-event: write to event_inbox idempotently by event ID (skip existing IDs).
 *    entitlements.changed upserts entitlements_cache only when the version is newer.
 *    (document.*, review.added trigger build-site in step 6, when builds are enabled.)
 *  - entitlements-pull (when the API fetches fresh flags): upsert the cache by version.
 *
 * Only the worker writes entitlements_cache and event_inbox.
 */

async function upsertCache(
  db: DB,
  orgId: string,
  version: number,
  flags: OrgEntitlements['flags'],
): Promise<void> {
  // Upsert only if the incoming version is newer than the stored version.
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
  // Ensure idempotency by skipping the event entirely if its ID already exists.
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
  // Record and skip other types at initialization (spec). document.*/review.added will
  // trigger build-site once builds are enabled (step 6).
  return { applied: true }
}
