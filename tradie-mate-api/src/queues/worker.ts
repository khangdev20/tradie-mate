import { withTenant } from '@tradiemate/contracts/tenant-db'
/**
 * TradieMate BullMQ Worker
 * Handles all background queue jobs:
 *   - document-ocr: Async OCR/verification of uploaded documents
 *   - xero-sync: Syncing invoices to Xero
 *   - vapi-transcript: Processing Vapi.ai call transcripts
 *   - licence-verify: Automated licence verification via state registries
 *   - licence-schedule: Nightly document expiry reminders + licence re-checks
 *   - webhook-replay: Retrying Twilio/Vapi webhooks saved to the inbox
 *
 * Run with: npm run queue:worker
 */

import { Worker, Queue, Job } from 'bullmq'
import { redisConnection } from '../config/redis'
import { assertCoreRole, db } from '../config/db'
import { tradeDocuments } from '../db/schema/documents'
import { invoices } from '../db/schema/invoices'
import { xeroConnections } from '../db/schema/xero'
import { licenceAutomationRuns } from '../db/schema/licenceAutomation'
import { eq, and, or, isNull, lt, sql } from 'drizzle-orm'
import { extractDocumentFields, evaluateOcrForDocumentType } from '../services/textract.service'
import { checkLicenceRegistry } from '../services/licence-registry.service'
import { CallToJobService, VapiCallPayload } from '../services/call-to-job.service'
import { DocumentExpiryService, LicenceVerifyJob } from '../services/document-expiry.service'
import { replayPendingWebhooks } from '../services/webhook-replay.service'
import { OutboxService } from '../services/outbox.service'
import { PartnerWebhookService } from '../services/partner-webhook.service'

// ─── Document OCR Worker ───────────────────────────────────────────────────

const documentOcrWorker = new Worker(
  'document-ocr',
  async (job: Job) => {
    const { documentId, storagePath, storageUrl, documentType } = job.data

    console.log(`[OCR] Processing document ${documentId} (${documentType})`)

    try {
      const storageRef = storagePath || storageUrl
      const ocr = await extractDocumentFields(storageRef, documentType)
      const status = evaluateOcrForDocumentType(ocr, documentType)

      await db
        .update(tradeDocuments)
        .set({
          status,
          ocrPayload: JSON.stringify(ocr),
          docNumber: ocr.licenceNumber,
          updatedAt: new Date(),
        })
        .where(eq(tradeDocuments.id, documentId))

      console.log(`[OCR] Document ${documentId} → ${status}`)
    } catch (err) {
      console.error(`[OCR] Failed to process document ${documentId}:`, err)
      throw err
    }
  },
  { connection: redisConnection, autorun: false, concurrency: 5 }
)

// ─── Xero Sync Worker ──────────────────────────────────────────────────────

const xeroSyncWorker = new Worker(
  'xero-sync',
  async (job: Job) => {
    const { invoiceId, tradieId } = job.data

    console.log(`[Xero] Syncing invoice ${invoiceId} for tradie ${tradieId}`)

    try {
      // Load Xero connection
      const [xeroConn] = await db
        .select()
        .from(xeroConnections)
        .where(and(eq(xeroConnections.tradieId, tradieId)))
        .limit(1)

      if (!xeroConn || xeroConn.disconnectedAt) {
        console.warn(`[Xero] No active connection for tradie ${tradieId}`)
        return
      }

      // Refresh token if expired
      let accessToken = xeroConn.accessToken
      if (new Date(xeroConn.tokenExpiresAt) <= new Date()) {
        const refreshed = await refreshXeroToken(xeroConn.refreshToken, xeroConn.tradieId)
        accessToken = refreshed
      }

      // Fetch invoice details
      const [mapping] = await db.execute<{ org_id: string | null }>(
        sql`select app_private.invoice_actor_org(${invoiceId}::uuid, ${tradieId}::uuid) as org_id`,
      )
      if (!mapping?.org_id) return
      const [invoice] = await withTenant(mapping.org_id, () => db
        .select()
        .from(invoices)
        .where(eq(invoices.id, invoiceId))
        .limit(1))

      if (!invoice) {
        console.warn(`[Xero] Invoice ${invoiceId} not found`)
        return
      }

      // Push to Xero API
      await syncInvoiceToXero(accessToken, xeroConn.tenantId, invoice)

      // Update last sync time
      await db
        .update(xeroConnections)
        .set({ lastSyncAt: new Date() })
        .where(eq(xeroConnections.tradieId, tradieId))

      console.log(`[Xero] Invoice ${invoiceId} synced successfully`)
    } catch (err) {
      console.error(`[Xero] Sync failed for invoice ${invoiceId}:`, err)
      await db
        .update(xeroConnections)
        .set({ syncError: String(err), lastSyncAt: new Date() })
        .where(eq(xeroConnections.tradieId, tradieId))
      throw err
    }
  },
  { connection: redisConnection, autorun: false, concurrency: 3 }
)

// ─── Vapi Transcript Worker ────────────────────────────────────────────────

const vapiTranscriptWorker = new Worker(
  'vapi-transcript',
  async (job: Job<VapiCallPayload>) => {
    console.log(`[Vapi] Processing transcript for call ${job.data.callId}`)
    const result = await CallToJobService.processVapiCall(job.data)
    console.log(`[Vapi] Call ${job.data.callId} processed:`, result)
  },
  { connection: redisConnection, autorun: false, concurrency: 2 }
)

// ─── Licence Verification Worker (Phase 4.1) ──────────────────────────────

const licenceVerifyWorker = new Worker(
  'licence-verify',
  async (job: Job<LicenceVerifyJob>) => {
    const { runId, tradieId, documentId, docType, state, licenceNumber } = job.data

    console.log(`[Licence] Verifying ${docType} for tradie ${tradieId} in ${state}`)

    await db
      .update(licenceAutomationRuns)
      .set({ status: 'IN_PROGRESS' })
      .where(eq(licenceAutomationRuns.id, runId))

    try {
      const result = await checkLicenceRegistry(tradieId, docType, state, licenceNumber)

      if (!result) {
        // Registry could not answer — leave the document untouched.
        await db
          .update(licenceAutomationRuns)
          .set({ status: 'NOT_FOUND', checkedAt: new Date() })
          .where(eq(licenceAutomationRuns.id, runId))
        return
      }

      await db
        .update(licenceAutomationRuns)
        .set({
          status: result.valid ? 'VERIFIED' : 'EXPIRED',
          checkedAt: new Date(),
          expiresAt: result.expiresAt,
          rawPayload: result,
        })
        .where(eq(licenceAutomationRuns.id, runId))

      // Only a later expiry date means the licence was renewed: that resets the
      // document and its reminders. "Still valid, same expiry" changes nothing,
      // otherwise the reminders would be re-sent every night.
      if (result.valid && result.expiresAt) {
        await db
          .update(tradeDocuments)
          .set({
            status: 'VERIFIED',
            verifiedAt: new Date(),
            expiresAt: result.expiresAt,
            expiry60DaySentAt: null,
            expiry30DaySentAt: null,
            expiry7DaySentAt: null,
            updatedAt: new Date(),
          })
          .where(and(
            eq(tradeDocuments.id, documentId),
            eq(tradeDocuments.tradieId, tradieId),
            or(isNull(tradeDocuments.expiresAt), lt(tradeDocuments.expiresAt, result.expiresAt)),
          ))
      }

      console.log(`[Licence] Verification complete for tradie ${tradieId}: ${result.valid ? 'VALID' : 'INVALID'}`)
    } catch (err) {
      await db
        .update(licenceAutomationRuns)
        .set({
          status: 'ERROR',
          errorMsg: String(err),
          checkedAt: new Date(),
        })
        .where(eq(licenceAutomationRuns.id, runId))
      throw err
    }
  },
  { connection: redisConnection, autorun: false, concurrency: 3 }
)

// ─── Scheduled Jobs ───────────────────────────────────────────────────────

const licenceVerifyQueue = new Queue('licence-verify', { connection: redisConnection })
const licenceScheduleQueue = new Queue('licence-schedule', { connection: redisConnection })
const webhookReplayQueue = new Queue('webhook-replay', { connection: redisConnection })
const outboxDispatchQueue = new Queue('outbox-dispatch', { connection: redisConnection })

const licenceScheduleWorker = new Worker(
  'licence-schedule',
  async () => {
    const today = new Date().toISOString().slice(0, 10)
    const summary = await DocumentExpiryService.runNightlyChecks(async (verifyJob) => {
      await licenceVerifyQueue.add('verify', verifyJob, {
        jobId: `licence-${verifyJob.documentId}-${today}`, // one check per document per day
        attempts: 3,
        backoff: { type: 'exponential', delay: 60_000 },
      })
    })
    console.log('[Cron] Nightly document checks:', summary)
  },
  { connection: redisConnection, autorun: false, concurrency: 1 }
)

async function registerSchedules() {
  await licenceScheduleQueue.upsertJobScheduler(
    'nightly-document-checks',
    { pattern: '0 2 * * *', tz: 'Australia/Brisbane' },
    { name: 'nightly' },
  )
  await webhookReplayQueue.upsertJobScheduler(
    'webhook-replay-every-5-min',
    { every: 5 * 60 * 1000 },
    { name: 'replay' },
  )
  await outboxDispatchQueue.upsertJobScheduler(
    'outbox-dispatch-every-10-sec',
    { every: 10 * 1000 },
    { name: 'dispatch' },
  )
}



// ─── Helpers ─────────────────────────────────────────────────────────────────

async function refreshXeroToken(refreshToken: string, tradieId: string): Promise<string> {
  const res = await fetch('https://identity.xero.com/connect/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${Buffer.from(`${process.env.XERO_CLIENT_ID}:${process.env.XERO_CLIENT_SECRET}`).toString('base64')}`,
    },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }),
  })

  if (!res.ok) throw new Error('Xero token refresh failed')
  const data = await res.json() as any

  await db
    .update(xeroConnections)
    .set({
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      tokenExpiresAt: new Date(Date.now() + data.expires_in * 1000),
    })
    .where(eq(xeroConnections.tradieId, tradieId))

  return data.access_token
}

async function syncInvoiceToXero(accessToken: string, tenantId: string, invoice: any) {
  const xeroInvoice = {
    Type: 'ACCREC',
    Reference: invoice.invoiceNumber,
    Status: invoice.status === 'PAID' ? 'PAID' : 'AUTHORISED',
    LineItems: [
      {
        Description: `TradieMate Invoice ${invoice.invoiceNumber}`,
        Quantity: 1,
        UnitAmount: (invoice.subtotalCents / 100).toFixed(2),
        TaxType: 'OUTPUT2', // Australian GST
        AccountCode: '200', // Standard sales account
      },
    ],
    DueDateString: invoice.dueAt ? new Date(invoice.dueAt).toISOString().split('T')[0] : undefined,
  }

  const res = await fetch('https://api.xero.com/api.xro/2.0/Invoices', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Xero-tenant-id': tenantId,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ Invoices: [xeroInvoice] }),
  })

  if (!res.ok) {
    const errBody = await res.text()
    throw new Error(`Xero API error ${res.status}: ${errBody}`)
  }
}

// ─── Webhook Replay Worker ─────────────────────────────────────────────────

const webhookReplayWorker = new Worker(
  'webhook-replay',
  async () => {
    const summary = await replayPendingWebhooks(10)
    if (summary.processed || summary.failed) console.log('[WebhookReplay]', summary)
  },
  { connection: redisConnection, autorun: false, concurrency: 1 },
)

// ─── Outbox Dispatch Worker (core -> business, ADR-0007) ────────────────────

const outboxDispatchWorker = new Worker(
  'outbox-dispatch',
  async () => {
    const summary = await OutboxService.dispatchPending(20)
    if (summary.sent || summary.failed) console.log('[OutboxDispatch]', summary)
    const partner = await PartnerWebhookService.dispatchPending(20)
    if (partner.sent || partner.failed) console.log('[PartnerWebhooks]', partner)
  },
  { connection: redisConnection, autorun: false, concurrency: 1 },
)

// ─── Start All Workers ────────────────────────────────────────────────────

console.log('🚀 TradieMate BullMQ Worker started')
async function startWorkers() {
  await assertCoreRole('tm_core_worker')
  await registerSchedules()
  for (const worker of [
    documentOcrWorker, xeroSyncWorker, vapiTranscriptWorker, licenceVerifyWorker,
    licenceScheduleWorker, webhookReplayWorker, outboxDispatchWorker,
  ]) {
    worker.run().catch((err) => console.error('Core worker stopped', { queue: worker.name, error: err.name }))
  }
}
startWorkers().catch((err) => {
  console.error('Core worker startup failed', err)
  process.exit(1)
})

console.log('  Workers: document-ocr, xero-sync, vapi-transcript, licence-verify, licence-schedule, webhook-replay, outbox-dispatch')

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('Shutting down workers...')
  await Promise.all([
    documentOcrWorker.close(),
    xeroSyncWorker.close(),
    vapiTranscriptWorker.close(),
    licenceVerifyWorker.close(),
    licenceScheduleWorker.close(),
    webhookReplayWorker.close(),
    outboxDispatchWorker.close(),
  ])
  process.exit(0)
})
