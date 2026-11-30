import { randomUUID } from 'node:crypto'
import { eq, and, lte, sql } from 'drizzle-orm'
import { db, type DB } from '../config/db'
import { env } from '../config/env'
import { outbox, orgVersions } from '../db/schema/outbox'
import { legacyTeamOrganisation, tradieGroups } from '../db/schema/teams'
import { EntitlementService } from './entitlement.service'
import { coreEvent, signPayload, type CoreEvent, type EventType } from '@tradiemate/contracts'

/**
 * Sender for core-to-business sync (ADR-0007).
 *
 * `org_id` = `tradie_groups.id`. In this phase, entitlements are based on the org's
 * tradie owner. `resolveOrgEntitlements` calls getEffectiveEntitlements for the owner and flattens
 * the result into flags. Business per-seat billing will require changes only in this function, preserving the contract.
 */

type Tx = Parameters<Parameters<DB['transaction']>[0]>[0]
type Executor = DB | Tx

export type OrgEntitlementFlags = Record<string, boolean | number>

export class OutboxService {
  /** Return the group (org) the tradie owns, or null if the tradie belongs to no business. */
  static async findOwnedOrgId(tradieId: string, exec: Executor = db): Promise<string | null> {
    const [group] = await exec
      .select({ id: tradieGroups.id })
      .from(tradieGroups)
      .where(and(eq(tradieGroups.ownerId, tradieId), legacyTeamOrganisation))
      .limit(1)
    return group?.id ?? null
  }

  /** Flatten the org's entitlements into flags for business. */
  static async resolveOrgEntitlements(
    orgId: string,
    exec: Executor = db,
  ): Promise<{ orgId: string; version: number; flags: OrgEntitlementFlags } | null> {
    const [group] = await exec
      .select({ ownerId: tradieGroups.ownerId })
      .from(tradieGroups)
      .where(eq(tradieGroups.id, orgId))
      .limit(1)
    if (!group) return null

    const { entitlements } = await EntitlementService.getEffectiveEntitlements(group.ownerId)
    const flags: OrgEntitlementFlags = {}
    for (const [k, v] of Object.entries(entitlements)) {
      if (typeof v === 'boolean' || typeof v === 'number') flags[k] = v
    }

    const [row] = await exec
      .select({ version: orgVersions.version })
      .from(orgVersions)
      .where(eq(orgVersions.orgId, orgId))
      .limit(1)

    return { orgId, version: row?.version ?? 0, flags }
  }

  /** Increment the org's version in the same transaction and return the new version. */
  private static async bumpVersion(orgId: string, tx: Executor): Promise<number> {
    const [row] = await tx
      .insert(orgVersions)
      .values({ orgId, version: 1, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: orgVersions.orgId,
        set: { version: sql`${orgVersions.version} + 1`, updatedAt: new Date() },
      })
      .returning({ version: orgVersions.version })
    return row.version
  }

  /**
   * Write an event to the outbox within transaction `tx`.
   * payloadBuilder takes the new version and builds a CoreEvent. Zod validates the payload.
   */
  static async emit(
    tx: Executor,
    params: { orgId: string; type: EventType; build: (ctx: { id: string; version: number; occurredAt: string }) => CoreEvent },
  ): Promise<void> {
    const version = await this.bumpVersion(params.orgId, tx)
    const id = randomUUID()
    const occurredAt = new Date().toISOString()
    const event = coreEvent.parse(params.build({ id, version, occurredAt }))

    await tx.insert(outbox).values({
      id: event.id,
      orgId: params.orgId,
      type: params.type,
      version,
      payload: event as unknown as Record<string, unknown>,
    })
  }

  /**
   * Emit `entitlements.changed` for the tradie's org within transaction `tx`.
   * Skip business sync if the tradie owns no org.
   */
  static async emitEntitlementsChangedForTradie(tx: Executor, tradieId: string): Promise<void> {
    const orgId = await this.findOwnedOrgId(tradieId, tx)
    if (!orgId) return
    await this.emitEntitlementsChangedForOrg(tx, orgId)
  }

  /**
   * Send pending events to the business worker (ADR-0007). Run periodically via the
   * `outbox-dispatch` queue. Sign with HMAC, retry with backoff, and keep failures `pending`
   * to prevent event loss. Return the sent and failed counts.
   */
  static async dispatchPending(limit = 20): Promise<{ sent: number; failed: number; skipped: number }> {
    const secret = env.OUTBOX_WEBHOOK_SECRET
    const url = env.BUSINESS_WEBHOOK_URL
    if (!secret || !url) {
      return { sent: 0, failed: 0, skipped: 0 } // business sync is unconfigured (dev)
    }

    const now = new Date()
    const rows = await db
      .select()
      .from(outbox)
      .where(and(eq(outbox.status, 'pending'), lte(outbox.nextAttemptAt, now)))
      .orderBy(outbox.createdAt)
      .limit(limit)

    let sent = 0
    let failed = 0
    for (const row of rows) {
      const body = JSON.stringify(row.payload)
      const signature = signPayload(body, secret)
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-TradieMate-Signature': signature },
          body,
        })
        if (res.ok) {
          await db
            .update(outbox)
            .set({ status: 'sent', sentAt: new Date() })
            .where(eq(outbox.id, row.id))
          sent++
        } else {
          await this.recordFailure(row.id, row.attempts, `HTTP ${res.status}`)
          failed++
        }
      } catch (err) {
        await this.recordFailure(row.id, row.attempts, err instanceof Error ? err.message : String(err))
        failed++
      }
    }
    return { sent, failed, skipped: 0 }
  }

  /** Backoff: 10s, 30s, 2m, 10m, 1h, capped at 6h. Keep events `pending` to prevent loss. */
  private static async recordFailure(id: string, attempts: number, error: string): Promise<void> {
    const next = attempts + 1
    const steps = [10_000, 30_000, 120_000, 600_000, 3_600_000]
    const delay = steps[Math.min(next - 1, steps.length - 1)] ?? 21_600_000
    const nextAttemptAt = new Date(Date.now() + Math.min(delay, 21_600_000))
    await db
      .update(outbox)
      .set({ attempts: next, lastError: error, nextAttemptAt })
      .where(eq(outbox.id, id))
  }

  static async emitEntitlementsChangedForOrg(tx: Executor, orgId: string): Promise<void> {
    const resolved = await this.resolveOrgEntitlements(orgId, tx)
    const flags = resolved?.flags ?? {}
    await this.emit(tx, {
      orgId,
      type: 'entitlements.changed',
      build: ({ id, version, occurredAt }) => ({
        id,
        type: 'entitlements.changed',
        orgId,
        version,
        occurredAt,
        flags,
      }),
    })
  }
}
