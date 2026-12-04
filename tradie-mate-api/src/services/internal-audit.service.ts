import { createHash } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { db, type DbTransaction } from '../config/db'
import { auditLog, idempotencyKeys } from '../db/schema/audit'
import { uuidV7 } from '../utils/uuid-v7'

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

  static async begin(params: {
    orgId: string
    scope: string
    key: string
    requestHash: string
  }): Promise<{ hit: true; response: unknown } | { hit: false }> {
    const [existing] = await db
      .select()
      .from(idempotencyKeys)
      .where(and(eq(idempotencyKeys.scope, params.scope), eq(idempotencyKeys.key, params.key)))
      .limit(1)

    if (existing?.status === 'completed') {
      return { hit: true, response: existing.response }
    }

    if (!existing) {
      await db.insert(idempotencyKeys).values({
        orgId: params.orgId,
        scope: params.scope,
        key: params.key,
        requestHash: params.requestHash,
        status: 'processing',
        expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
      })
    }

    return { hit: false }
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
