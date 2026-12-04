import { FastifyInstance, FastifyRequest } from 'fastify'
import { requireAuth, requireOnboarded } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { jobs } from '../../db/schema/jobs'
import { eq, and } from 'drizzle-orm'
import { JobService, JobStatus } from '../../services/job.service'
import { EntitlementService } from '../../services/entitlement.service'
import { PaymentService, requireManualMethod } from '../../services/payment.service'
import { createInvoice, requireInvoiceKey, saveInvoiceSignature } from '../../services/invoice-write.service'
import { requireTenant } from '../../utils/tenant'
import { AppError } from '../../utils/errors'
import { redis } from '../../utils/redis'

interface SyncAction {
  action: 'UPDATE_STATUS' | 'CREATE_INVOICE' | 'CREATE_JOB' | 'PAY_INVOICE' | 'RECORD_CASH_PAYMENT' | 'SAVE_SIGNATURE'
  payload: any
  idempotencyKey?: string
}

const IDEMPOTENCY_TTL_SECONDS = 60 * 60 * 24 * 7

async function isDuplicateSync(scope: string, idempotencyKey?: string): Promise<boolean> {
  if (!idempotencyKey) return false
  const key = `sync:idempotency:${scope}:${idempotencyKey}`
  const exists = await redis.get(key)
  return exists === '1'
}

async function markSyncProcessed(scope: string, idempotencyKey?: string): Promise<void> {
  if (!idempotencyKey) return
  const key = `sync:idempotency:${scope}:${idempotencyKey}`
  await redis.set(key, '1', 'EX', IDEMPOTENCY_TTL_SECONDS)
}

export async function syncRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireAuth)
  fastify.addHook('preHandler', requireOnboarded)

  fastify.post('/', async (request: FastifyRequest<{
    Body: { queue: SyncAction[]; orgId: string; profileId: string }
  }>) => {
    const { queue } = request.body ?? {}
    const { orgId, profileId, accountId: tradieId } = requireTenant(request)

    if (!queue || !Array.isArray(queue)) {
      throw new AppError('Queue must be an array of sync actions.', 400, 'VALIDATION_ERROR')
    }

    for (const item of queue) {
      if (!item || typeof item.action !== 'string' || !item.payload || typeof item.payload !== 'object') {
        throw new AppError('Invalid sync action.', 422, 'VALIDATION_ERROR')
      }
      if (item.action === 'PAY_INVOICE' || (item.action === 'RECORD_CASH_PAYMENT' && item.payload?.paymentMethod !== undefined)) {
        const method = requireManualMethod(item.payload?.paymentMethod)
        if (item.action === 'RECORD_CASH_PAYMENT' && method !== 'CASH') {
          throw new AppError('Only cash can be recorded with this action.', 422, 'MANUAL_PAYMENT_REQUIRED')
        }
      }
    }
    if (request.body.orgId !== orgId || request.body.profileId !== profileId) {
      throw new AppError('Switch back to the profile that queued these changes.', 409, 'PROFILE_ENDED')
    }
    const queueScope = `${orgId}:${profileId}`

    let syncedCount = 0
    const results: { action: string; status: 'SUCCESS' | 'SKIPPED' | 'FAILED'; error?: string }[] = []

    for (const item of queue) {
      try {
        if (item.action !== 'CREATE_INVOICE' && item.idempotencyKey && (await isDuplicateSync(queueScope, item.idempotencyKey))) {
          results.push({ action: item.action, status: 'SKIPPED', error: 'Already processed' })
          continue
        }

        if (item.action === 'UPDATE_STATUS') {
          const { jobId, status, timestamp, expectedVersion } = item.payload
          const normalizedStatus = JobService.normalizeStatus(status) as JobStatus
          const versionHint = typeof expectedVersion === 'number' && Number.isInteger(expectedVersion)
            ? expectedVersion
            : undefined

          const [job] = await db
            .select({ updatedAt: jobs.updatedAt, status: jobs.status, version: jobs.version })
            .from(jobs)
            .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
            .limit(1)

          if (!job) {
            results.push({ action: 'UPDATE_STATUS', status: 'FAILED', error: 'Job not found' })
            continue
          }

          // Until clients send expectedVersion, keep the legacy timestamp skip.
          // Once expectedVersion is present, JobService CAS owns conflict detection.
          if (versionHint === undefined && timestamp) {
            const clientTime = new Date(timestamp)
            if (job.updatedAt && job.updatedAt > clientTime) {
              results.push({
                action: 'UPDATE_STATUS',
                status: 'SKIPPED',
                error: 'Server version is newer',
              })
              continue
            }
          }

          try {
            await JobService.transitionStatus(jobId, orgId, normalizedStatus, versionHint)
          } catch (error) {
            if (error instanceof AppError && error.code === 'JOB_VERSION_CONFLICT') {
              results.push({
                action: 'UPDATE_STATUS',
                status: 'FAILED',
                error: 'JOB_VERSION_CONFLICT',
              })
              continue
            }
            throw error
          }

          await markSyncProcessed(queueScope, item.idempotencyKey)
          results.push({ action: 'UPDATE_STATUS', status: 'SUCCESS' })
          syncedCount++
        } else if (item.action === 'CREATE_INVOICE') {
          await createInvoice({
            orgId, tradieId, body: item.payload, offlineInvoiceId: item.payload.invoiceId,
            key: requireInvoiceKey(item.idempotencyKey),
          })
          results.push({ action: 'CREATE_INVOICE', status: 'SUCCESS' })
          syncedCount++
        } else if (item.action === 'CREATE_JOB') {
          const {
            title,
            customerName,
            customerPhone,
            address,
            scheduledAt,
            estimatedDurationMin,
            source,
            notes,
          } = item.payload

          await EntitlementService.requireUsageLimit(tradieId, 'jobsCreated', 'maxJobsPerMonth')

          await JobService.createJob(tradieId, {
            title,
            customerName,
            customerPhone,
            address,
            scheduledAt,
            estimatedDurationMin,
            source: source ?? 'MANUAL',
            notes,
          }, orgId)

          await EntitlementService.incrementUsage(tradieId, 'jobsCreated')
          await markSyncProcessed(queueScope, item.idempotencyKey)
          results.push({ action: 'CREATE_JOB', status: 'SUCCESS' })
          syncedCount++
        } else if (item.action === 'SAVE_SIGNATURE') {
          await saveInvoiceSignature(orgId, item.payload.invoiceId, item.payload.signatureData)
          await markSyncProcessed(queueScope, item.idempotencyKey)
          results.push({ action: item.action, status: 'SUCCESS' })
          syncedCount++
        } else if (item.action === 'PAY_INVOICE' || item.action === 'RECORD_CASH_PAYMENT') {
          const { invoiceId, signatureData } = item.payload
          const method = item.action === 'RECORD_CASH_PAYMENT' ? 'CASH' : requireManualMethod(item.payload.paymentMethod)
          if (signatureData !== undefined) await saveInvoiceSignature(orgId, invoiceId, signatureData)
          await PaymentService.markInvoicePaid({
            orgId, profileId, invoiceId, method, source: 'offline_sync', requestId: request.id,
          })
          await markSyncProcessed(queueScope, item.idempotencyKey)
          results.push({ action: item.action, status: 'SUCCESS' })
          syncedCount++
        } else {
          results.push({ action: item.action, status: 'FAILED', error: 'Action not supported' })
        }
      } catch (err: any) {
        console.error(`Sync item failed: ${item.action}`, err)
        results.push({ action: item.action, status: 'FAILED', error: err.message })
      }
    }

    return {
      success: true,
      data: {
        syncedCount,
        results,
      },
    }
  })
}
