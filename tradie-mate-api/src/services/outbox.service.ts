import { randomUUID } from 'node:crypto'
import { eq, and, lte, sql } from 'drizzle-orm'
import { db, type DB } from '../config/db'
import { env } from '../config/env'
import { outbox, orgVersions } from '../db/schema/outbox'
import { tradieGroups } from '../db/schema/teams'
import { EntitlementService } from './entitlement.service'
import { coreEvent, signPayload, type CoreEvent, type EventType } from '@tradiemate/contracts'

/**
 * Phía GỬI của đồng bộ core -> business (ADR-0007).
 *
 * `org_id` = `tradie_groups.id`. Entitlement vẫn tính theo owner tradie ở phase
 * này; `resolveOrgEntitlements` map owner -> getEffectiveEntitlements rồi phẳng
 * hoá thành flags. Khi Business per-seat tới, chỉ hàm này đổi, contract giữ nguyên.
 */

type Tx = Parameters<Parameters<DB['transaction']>[0]>[0]
type Executor = DB | Tx

export type OrgEntitlementFlags = Record<string, boolean | number>

export class OutboxService {
  /** Group (org) mà một tradie sở hữu, nếu có. Trả null nếu tradie chưa thuộc business nào. */
  static async findOwnedOrgId(tradieId: string, exec: Executor = db): Promise<string | null> {
    const [group] = await exec
      .select({ id: tradieGroups.id })
      .from(tradieGroups)
      .where(eq(tradieGroups.ownerId, tradieId))
      .limit(1)
    return group?.id ?? null
  }

  /** Phẳng hoá entitlement của org thành flags cho business. */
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

  /** Tăng version của org trong cùng transaction và trả version mới. */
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
   * Ghi một event vào outbox TRONG transaction `tx`.
   * payloadBuilder nhận version mới để dựng CoreEvent; payload được validate zod.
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
   * Phát `entitlements.changed` cho org mà một tradie sở hữu, trong transaction `tx`.
   * Bỏ qua (no-op) nếu tradie chưa sở hữu org nào — chưa cần đồng bộ sang business.
   */
  static async emitEntitlementsChangedForTradie(tx: Executor, tradieId: string): Promise<void> {
    const orgId = await this.findOwnedOrgId(tradieId, tx)
    if (!orgId) return
    await this.emitEntitlementsChangedForOrg(tx, orgId)
  }

  /**
   * Gửi các event pending sang business worker (ADR-0007). Chạy định kỳ bởi queue
   * `outbox-dispatch`. Ký HMAC, retry với backoff; giữ `pending` khi lỗi để không
   * mất event. Trả tóm tắt số sent/failed.
   */
  static async dispatchPending(limit = 20): Promise<{ sent: number; failed: number; skipped: number }> {
    const secret = env.OUTBOX_WEBHOOK_SECRET
    const url = env.BUSINESS_WEBHOOK_URL
    if (!secret || !url) {
      return { sent: 0, failed: 0, skipped: 0 } // business sync chưa cấu hình (dev)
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

  /** Backoff: 10s, 30s, 2m, 10m, 1h, trần 6h. Giữ `pending` để không mất event. */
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
