import { createHash } from 'node:crypto'
import { and, eq, lt, or, sql } from 'drizzle-orm'
import { db, type DbTransaction } from '../config/db'
import { auditLog, idempotencyKeys } from '../db/schema/audit'
import { AppError } from '../utils/errors'
import { uuidV7 } from '../utils/uuid-v7'

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60_000

type AuditSource = 'app' | 'panel' | 'website' | 'webhook' | 'worker'

export class InternalAuditService {
  static async write(params: {
    orgId: string
    action: string
    entity: string
    entityId?: string | null
    requestId: string
    source?: AuditSource
    profileId?: string | null
    accountId?: string | null
    changes?: Record<string, unknown>
  }, exec: typeof db | DbTransaction = db) {
    await exec.insert(auditLog).values({
      id: uuidV7(),
      orgId: params.orgId,
      accountId: params.accountId ?? null,
      profileId: params.profileId ?? null,
      action: params.action,
      entity: params.entity,
      entityId: params.entityId ?? null,
      changes: params.changes ?? null,
      requestId: params.requestId,
      source: params.source ?? 'panel',
    })
  }
}

export class InternalIdempotency {
  static hashRequest(payload: unknown): string {
    return createHash('sha256').update(JSON.stringify(payload)).digest('hex')
  }

  /**
   * Claims `key` for this request, or returns the stored response of a completed one.
   * A key another request is still processing gives 409 IDEMPOTENCY_IN_PROGRESS, so a
   * concurrent double submit cannot repeat a side effect (ADR-0042 D13). A failed key, or a
   * processing key older than 60 s (its request died), may be claimed again.
   */
  static async begin(params: {
    orgId: string
    scope: string
    key: string
    requestHash: string
  }): Promise<{ hit: true; response: unknown } | { hit: false }> {
    const match = and(eq(idempotencyKeys.scope, params.scope), eq(idempotencyKeys.key, params.key))

    const inserted = await db
      .insert(idempotencyKeys)
      .values({
        orgId: params.orgId,
        scope: params.scope,
        key: params.key,
        requestHash: params.requestHash,
        status: 'processing',
        expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
      })
      .onConflictDoNothing({ target: [idempotencyKeys.scope, idempotencyKeys.key] })
      .returning({ id: idempotencyKeys.id })
    if (inserted.length > 0) return { hit: false }

    const [existing] = await db.select().from(idempotencyKeys).where(match).limit(1)
    if (existing?.status === 'completed') return { hit: true, response: existing.response }

    // Claim a failed or stale key atomically: only one retry wins.
    const reclaimed = await db
      .update(idempotencyKeys)
      .set({ status: 'processing', requestHash: params.requestHash, createdAt: sql`now()`, expiresAt: sql`now() + interval '1 day'` })
      .where(and(match, or(
        eq(idempotencyKeys.status, 'failed'),
        and(eq(idempotencyKeys.status, 'processing'), lt(idempotencyKeys.createdAt, sql`now() - interval '60 seconds'`)),
      )))
      .returning({ id: idempotencyKeys.id })
    if (reclaimed.length > 0) return { hit: false }

    throw new AppError('This request is already being processed. Try again shortly.', 409, 'IDEMPOTENCY_IN_PROGRESS')
  }

  static async complete(scope: string, key: string, response: unknown) {
    await db
      .update(idempotencyKeys)
      .set({ status: 'completed', response })
      .where(and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key)))
  }

  static async fail(scope: string, key: string) {
    await db
      .update(idempotencyKeys)
      .set({ status: 'failed' })
      .where(and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key)))
  }
}
