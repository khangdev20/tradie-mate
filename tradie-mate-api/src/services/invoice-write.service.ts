import { createHash } from 'node:crypto'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db, type DbTransaction } from '../config/db'
import { customers } from '../db/schema/customers'
import { jobs } from '../db/schema/jobs'
import { idempotencyKeys } from '../db/schema/audit'
import { invoiceItems, invoices, invoiceSequence } from '../db/schema/invoices'
import { organisations } from '../db/schema/teams'
import { AppError } from '../utils/errors'
import { EntitlementService } from './entitlement.service'
import { calculateInvoiceTotals, formatInvoiceNumber } from './invoice.service'
import { StorageService } from './storage.service'
import { invoiceCreateBodySchema } from '@tradiemate/contracts'

const invoiceInput = invoiceCreateBodySchema

export function requireInvoiceKey(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 128) {
    throw new AppError('A valid Idempotency-Key is required.', 422, 'IDEMPOTENCY_KEY_REQUIRED')
  }
  return value.trim()
}

async function findInvoiceCustomer(tx: DbTransaction, orgId: string, jobId: string, customerId?: string) {
  const [job] = await tx.select({ customerId: jobs.customerId }).from(jobs)
    .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId))).limit(1)
  if (!job) throw new AppError('Job not found.', 404, 'JOB_NOT_FOUND')

  const linkedCustomerId = customerId ?? job.customerId
  if (linkedCustomerId) {
    const [customer] = await tx.select({ id: customers.id }).from(customers)
      .where(and(eq(customers.id, linkedCustomerId), eq(customers.orgId, orgId))).limit(1)
    if (!customer) throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND')
  }
  return linkedCustomerId
}

type Invoice = typeof invoices.$inferSelect
type CreatedInvoice = { statusCode: 201; body: { success: true; data: Invoice } }

export async function createInvoice(params: {
  orgId: string
  tradieId: string
  body: unknown
  key: string
  offlineInvoiceId?: string
}): Promise<{ response: CreatedInvoice; replay: boolean }> {
  const { orgId, tradieId, key, offlineInvoiceId } = params
  const parsed = invoiceInput.safeParse(params.body)
  if (!parsed.success || (offlineInvoiceId !== undefined && !z.string().uuid().safeParse(offlineInvoiceId).success)) {
    throw new AppError('Invalid invoice details.', 422, 'VALIDATION_ERROR', parsed.success ? undefined : parsed.error.issues)
  }
  const input = parsed.data
  const scope = `invoice.create:${orgId}`
  const requestHash = createHash('sha256').update(JSON.stringify({ input, offlineInvoiceId })).digest('hex')
  const keyPredicate = and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key))

  return db.transaction(async (tx) => {
    const [claim] = await tx.insert(idempotencyKeys)
      .values({ orgId, scope, key, requestHash, expiresAt: new Date(Date.now() + 7 * 86_400_000) })
      .onConflictDoNothing({ target: [idempotencyKeys.scope, idempotencyKeys.key] })
      .returning({ id: idempotencyKeys.id })

    if (!claim) {
      const [previous] = await tx.select().from(idempotencyKeys).where(keyPredicate).limit(1)
      if (previous?.requestHash !== requestHash) {
        throw new AppError('Idempotency-Key already belongs to another invoice request.', 409, 'IDEMPOTENCY_CONFLICT')
      }
      if (previous.status !== 'completed' || !previous.response) {
        throw new AppError('Invoice creation is still in progress.', 409, 'INVOICE_IN_PROGRESS')
      }
      return { response: previous.response as CreatedInvoice, replay: true }
    }

    const customerId = await findInvoiceCustomer(tx, orgId, input.jobId, input.customerId)
    const [org] = await tx.select({ gstRegistered: organisations.gstRegistered })
      .from(organisations).where(eq(organisations.id, orgId)).limit(1)
    const gstRegistered = org?.gstRegistered === true
    const totals = calculateInvoiceTotals(input.items, { gstRegistered })
    const [sequence] = await tx.insert(invoiceSequence).values({ orgId, counter: 1 })
      .onConflictDoUpdate({ target: invoiceSequence.orgId, set: { counter: sql`${invoiceSequence.counter} + 1` } })
      .returning({ counter: invoiceSequence.counter })
    await EntitlementService.requireUsageLimit(tradieId, 'invoicesCreated', 'maxInvoicesPerMonth', tx)

    const [invoice] = await tx.insert(invoices).values({
      id: offlineInvoiceId,
      orgId,
      tradieId,
      jobId: input.jobId,
      customerId,
      invoiceNumber: formatInvoiceNumber(sequence.counter),
      sequenceNumber: sequence.counter,
      status: 'DRAFT',
      subtotalCents: totals.subtotalCents,
      gstCents: totals.gstCents,
      totalCents: totals.totalCents,
      gstRegisteredAtIssue: gstRegistered,
      dueAt: new Date(Date.now() + 7 * 86_400_000),
    }).onConflictDoNothing().returning()
    if (!invoice) throw new AppError('An invoice already exists for this job.', 409, 'INVOICE_ALREADY_EXISTS')

    await tx.insert(invoiceItems).values(totals.lines.map((line) => ({ ...line, invoiceId: invoice.id })))
    await EntitlementService.incrementUsage(tradieId, 'invoicesCreated', tx)

    const response: CreatedInvoice = { statusCode: 201, body: { success: true, data: invoice } }
    await tx.update(idempotencyKeys).set({ response, status: 'completed' }).where(keyPredicate)
    return { response, replay: false }
  })
}

export async function saveInvoiceSignature(orgId: string, invoiceId: string, signature: unknown) {
  if (typeof signature !== 'string' || signature.replace(/^data:image\/\w+;base64,/, '').length < 200) {
    throw new AppError('Please ask the customer to sign again.', 400, 'INVALID_SIGNATURE')
  }
  if (!z.string().uuid().safeParse(invoiceId).success) {
    throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
  }
  const ownership = and(eq(invoices.id, invoiceId), eq(invoices.orgId, orgId))
  const [invoice] = await db.select().from(invoices).where(ownership).limit(1)
  if (!invoice) throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
  if (invoice.signatureData === signature && invoice.signedAt) {
    return {
      invoiceId,
      status: invoice.status,
      signedAt: invoice.signedAt,
      hasSignature: true,
      signaturePath: `/api/v1/invoices/${invoice.id}/signature/file`,
    }
  }
  if (invoice.lockedAt) throw new AppError('This invoice is locked.', 409, 'INVOICE_LOCKED')

  const signatureKey = await StorageService.uploadSignature(invoice.tradieId, invoice.id, signature)
  const signedAt = new Date()
  const [updated] = await db.update(invoices)
    .set({ signatureData: signature, signatureUrl: signatureKey, signedAt, updatedAt: signedAt })
    .where(and(ownership, isNull(invoices.lockedAt)))
    .returning({ invoiceId: invoices.id, status: invoices.status, signedAt: invoices.signedAt })
  if (!updated) throw new AppError('This invoice is locked.', 409, 'INVOICE_LOCKED')
  return {
    ...updated,
    hasSignature: true,
    signaturePath: `/api/v1/invoices/${updated.invoiceId}/signature/file`,
  }
}
