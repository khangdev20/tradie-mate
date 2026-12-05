import { randomUUID } from 'node:crypto'
import { eq, and, lte, isNull, or, sql } from 'drizzle-orm'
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

    const { entitlements } = await EntitlementService.getEffectiveEntitlements(group.ownerId, exec)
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
    const orgs = await tx.select({ id: tradieGroups.id }).from(tradieGroups)
      .where(eq(tradieGroups.ownerId, tradieId)).orderBy(tradieGroups.id).for('update')
    const [previous] = await tx.execute<{ org_id: string | null }>(
      sql`select current_setting('app.current_org_id', true) as org_id`,
    )
    for (const org of orgs) {
      await tx.execute(sql`select set_config('app.current_org_id', ${org.id}, true)`)
      await this.emitEntitlementsChangedForOrg(tx, org.id)
    }
    await tx.execute(sql`select set_config('app.current_org_id', ${previous?.org_id ?? ''}, true)`)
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

    const leaseId = randomUUID()
    const now = new Date()
    const rows = await db.transaction(async (tx) => {
      const claimed = await tx.select().from(outbox)
        .where(and(eq(outbox.status, 'pending'), lte(outbox.nextAttemptAt, now),
          or(isNull(outbox.leaseUntil), lte(outbox.leaseUntil, now))))
        .orderBy(outbox.createdAt).limit(Math.min(limit, 20)).for('update', { skipLocked: true })
      for (const row of claimed) {
        await tx.update(outbox).set({ leaseId, leaseUntil: new Date(now.getTime() + 60_000) })
          .where(eq(outbox.id, row.id))
      }
      return claimed
    })

    const summary = { sent: 0, failed: 0, skipped: 0 }
    for (let i = 0; i < rows.length; i += 4) {
      const batch = rows.slice(i, i + 4)
      await Promise.all(batch.map(async (row) => {
        const body = JSON.stringify(row.payload)
        let failure: string | undefined
        const deadline = AbortSignal.timeout(5_000)
        try {
          const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-TradieMate-Signature': signPayload(body, secret) },
            body,
            signal: deadline,
            redirect: 'error',
          })
          await response.body?.cancel()
          if (!response.ok) failure = `HTTP ${response.status}`
        } catch (error) {
          failure = error instanceof Error ? error.message : String(error)
        }

        const lease = and(eq(outbox.id, row.id), eq(outbox.leaseId, leaseId))
        const release = { leaseId: null, leaseUntil: null }
        const attempts = row.attempts + 1
        const delay = [10_000, 30_000, 120_000, 600_000, 3_600_000][attempts - 1] ?? 21_600_000
        const [saved] = await db.update(outbox).set(failure ? {
          ...release, attempts, lastError: failure, nextAttemptAt: new Date(Date.now() + delay),
        } : {
          ...release, status: 'sent', sentAt: new Date(), lastError: null,
        }).where(lease).returning({ id: outbox.id })
        if (!saved) summary.skipped++
        else if (failure) {
          summary.failed++
          console.warn('Core outbox delivery will retry', {
            eventId: row.id, attempts, timedOut: deadline.aborted,
            pendingAgeMs: now.getTime() - row.createdAt.getTime(),
          })
        } else summary.sent++
      }))
    }
    return summary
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
