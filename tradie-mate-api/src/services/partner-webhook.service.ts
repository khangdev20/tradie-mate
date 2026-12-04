import { randomUUID } from 'node:crypto'
import { and, eq, isNull, lte, or } from 'drizzle-orm'
import { signPayload, type PartnerEventType, partnerWebhookPayloadSchema } from '@tradiemate/contracts'
import { db, type DbTransaction } from '../config/db'
import { webhookDeliveries, webhookEndpoints } from '../db/schema/partner'

type Executor = typeof db | DbTransaction

const BACKOFF_MS = [10_000, 30_000, 120_000, 600_000, 3_600_000]

export class PartnerWebhookService {
  static async enqueue(
    exec: Executor,
    params: {
      orgId: string
      type: PartnerEventType
      data: Record<string, unknown>
      eventId?: string
    },
  ): Promise<number> {
    const endpoints = await exec
      .select()
      .from(webhookEndpoints)
      .where(and(
        eq(webhookEndpoints.orgId, params.orgId),
        eq(webhookEndpoints.isActive, true),
        isNull(webhookEndpoints.revokedAt),
      ))

    const eventId = params.eventId ?? randomUUID()
    const occurredAt = new Date().toISOString()
    let queued = 0

    for (const endpoint of endpoints) {
      if (!endpoint.subscribedEvents?.includes(params.type)) continue
      const payload = partnerWebhookPayloadSchema.parse({
        id: eventId,
        type: params.type,
        orgId: params.orgId,
        occurredAt,
        data: params.data,
      })
      const inserted = await exec.insert(webhookDeliveries).values({
        orgId: params.orgId,
        endpointId: endpoint.id,
        eventId,
        eventType: params.type,
        payload,
        status: 'pending',
      }).onConflictDoNothing().returning({ id: webhookDeliveries.id })
      if (inserted.length) queued += 1
    }
    return queued
  }

  static async dispatchPending(limit = 20): Promise<{ sent: number; failed: number; skipped: number }> {
    const leaseId = randomUUID()
    const now = new Date()
    const rows = await db.transaction(async (tx) => {
      const claimed = await tx.select({
        delivery: webhookDeliveries,
        endpoint: webhookEndpoints,
      })
        .from(webhookDeliveries)
        .innerJoin(webhookEndpoints, and(
          eq(webhookEndpoints.id, webhookDeliveries.endpointId),
          eq(webhookEndpoints.orgId, webhookDeliveries.orgId),
        ))
        .where(and(
          eq(webhookDeliveries.status, 'pending'),
          lte(webhookDeliveries.nextAttemptAt, now),
          or(isNull(webhookDeliveries.leaseUntil), lte(webhookDeliveries.leaseUntil, now)),
        ))
        .orderBy(webhookDeliveries.createdAt)
        .limit(Math.min(limit, 20))
        .for('update', { skipLocked: true })

      for (const row of claimed) {
        await tx.update(webhookDeliveries).set({
          leaseId,
          leaseUntil: new Date(now.getTime() + 60_000),
        }).where(eq(webhookDeliveries.id, row.delivery.id))
      }
      return claimed
    })

    const summary = { sent: 0, failed: 0, skipped: 0 }
    for (const row of rows) {
      const body = JSON.stringify(row.delivery.payload)
      const signature = signPayload(body, row.endpoint.secret)
      let failure: string | undefined
      let responseStatus: number | undefined
      try {
        const response = await fetch(row.endpoint.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-TradieMate-Signature': signature,
            'X-TradieMate-Event': row.delivery.eventType,
            'X-TradieMate-Delivery': row.delivery.id,
          },
          body,
          signal: AbortSignal.timeout(5_000),
          redirect: 'error',
        })
        responseStatus = response.status
        await response.body?.cancel()
        if (!response.ok) failure = `HTTP ${response.status}`
      } catch (error) {
        failure = error instanceof Error ? error.message : String(error)
      }

      const lease = and(eq(webhookDeliveries.id, row.delivery.id), eq(webhookDeliveries.leaseId, leaseId))
      const release = { leaseId: null, leaseUntil: null }
      const attempts = row.delivery.attemptCount + 1
      const delay = BACKOFF_MS[attempts - 1] ?? 21_600_000
      const [saved] = await db.update(webhookDeliveries).set(failure ? {
        ...release,
        attemptCount: attempts,
        lastError: failure,
        responseStatus: responseStatus ?? null,
        nextAttemptAt: new Date(Date.now() + delay),
        status: attempts >= 8 ? 'failed' : 'pending',
      } : {
        ...release,
        status: 'delivered',
        deliveredAt: new Date(),
        lastError: null,
        responseStatus: responseStatus ?? 200,
        attemptCount: attempts,
      }).where(lease).returning({ id: webhookDeliveries.id })

      if (!saved) summary.skipped += 1
      else if (failure) summary.failed += 1
      else summary.sent += 1
    }
    return summary
  }
}
