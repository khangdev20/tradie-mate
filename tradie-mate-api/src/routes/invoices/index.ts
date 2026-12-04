import type { FastifyInstance } from 'fastify'
import { and, desc, eq, lt, or } from 'drizzle-orm'
import { listCursorQuerySchema } from '@tradiemate/contracts'
import { requireAuth, requireOnboarded } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { invoices, invoiceItems } from '../../db/schema/invoices'
import { tradies } from '../../db/schema/tradies'
import { requireTenant } from '../../utils/tenant'
import { AppError } from '../../utils/errors'
import { createInvoice, requireInvoiceKey, saveInvoiceSignature } from '../../services/invoice-write.service'
import { PaymentService, requireManualMethod } from '../../services/payment.service'
import { generateInvoicePdf } from '../../services/pdf.service'
import { decodeCreatedCursor, nextCreatedCursor } from '../../utils/cursor'

async function getInvoicePdf(invoice: typeof invoices.$inferSelect, orgId: string) {
  if (invoice.pdfUrl) return invoice.pdfUrl

  const [tradie] = await db.select({ firstName: tradies.firstName, lastName: tradies.lastName, abn: tradies.abn })
    .from(tradies).where(eq(tradies.id, invoice.tradieId)).limit(1)
  const items = await db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, invoice.id))
  const { pdfUrl } = await generateInvoicePdf({
    invoiceId: invoice.id,
    tradieId: invoice.tradieId,
    invoiceNumber: invoice.invoiceNumber,
    tradieName: `${tradie?.firstName ?? ''} ${tradie?.lastName ?? ''}`.trim(),
    abn: tradie?.abn,
    items: items.map((item) => ({
      description: item.description, quantity: item.qty,
      unitPriceCents: item.unitPriceCents, lineTotalCents: item.lineTotalCents,
    })),
    subtotalCents: invoice.subtotalCents,
    gstCents: invoice.gstCents,
    totalCents: invoice.totalCents,
    dueAt: invoice.dueAt,
  })
  await db.update(invoices).set({ pdfUrl, pdfGeneratedAt: new Date() })
    .where(and(eq(invoices.id, invoice.id), eq(invoices.orgId, orgId)))
  return pdfUrl
}

export async function invoiceRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireAuth)
  fastify.addHook('preHandler', requireOnboarded)

  // 0. List invoices for tradie — cursor pagination (ADR-0044)
  fastify.get<{ Querystring: { status?: string; limit?: number; offset?: number; cursor?: string } }>('/', async (request) => {
    const cursorQuery = listCursorQuerySchema.safeParse(request.query)
    if (!cursorQuery.success) {
      throw new AppError('Invalid pagination.', 422, 'VALIDATION_ERROR', cursorQuery.error.issues)
    }
    const { status, offset = 0 } = request.query as { status?: string; offset?: number }
    const { orgId } = requireTenant(request)
    const limit = cursorQuery.data.limit
    const cursor = decodeCreatedCursor(cursorQuery.data.cursor)

    const conditions = [eq(invoices.orgId, orgId)]
    if (status) {
      conditions.push(eq(invoices.status, status as any))
    }
    if (cursor) {
      const createdAt = new Date(cursor.createdAt)
      conditions.push(or(
        lt(invoices.createdAt, createdAt),
        and(eq(invoices.createdAt, createdAt), lt(invoices.id, cursor.id)),
      )!)
    }

    const invoiceList = await db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        status: invoices.status,
        subtotalCents: invoices.subtotalCents,
        gstCents: invoices.gstCents,
        totalCents: invoices.totalCents,
        jobId: invoices.jobId,
        customerId: invoices.customerId,
        dueAt: invoices.dueAt,
        paidAt: invoices.paidAt,
        signedAt: invoices.signedAt,
        createdAt: invoices.createdAt,
        updatedAt: invoices.updatedAt,
      })
      .from(invoices)
      .where(and(...conditions))
      .orderBy(desc(invoices.createdAt), desc(invoices.id))
      .limit(limit)
      .offset(cursor ? 0 : offset)

    return {
      success: true,
      data: {
        invoices: invoiceList,
        meta: {
          limit,
          offset: cursor ? undefined : offset,
          nextCursor: nextCreatedCursor(invoiceList, limit),
        },
      },
    }
  })


  fastify.post('/', async (request, reply) => {
    const { orgId, accountId } = requireTenant(request)
    const { response, replay } = await createInvoice({
      orgId, tradieId: accountId, body: request.body, key: requireInvoiceKey(request.headers['idempotency-key']),
    })
    if (!replay) {
      try {
        await getInvoicePdf(response.body.data, orgId)
      } catch (error) {
        request.log.warn({ err: error, invoiceId: response.body.data.id }, 'Invoice PDF generation failed')
      }
    }
    return reply.code(response.statusCode).send(response.body)
  })

  fastify.get<{ Params: { id: string } }>('/:id/pdf', async (request) => {
    const { orgId } = requireTenant(request)
    const [invoice] = await db.select().from(invoices)
      .where(and(eq(invoices.id, request.params.id), eq(invoices.orgId, orgId))).limit(1)
    if (!invoice) throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
    return { success: true, data: { pdfUrl: await getInvoicePdf(invoice, orgId) } }
  })

  fastify.patch<{ Params: { id: string }; Body: { signatureData?: unknown } }>('/:id/signature', async (request) => {
    const { orgId } = requireTenant(request)
    const data = await saveInvoiceSignature(orgId, request.params.id, request.body?.signatureData)
    return { success: true, data }
  })

  fastify.patch<{ Params: { id: string }; Body: { paymentMethod?: unknown; signatureData?: unknown } }>('/:id/paid', async (request) => {
    const { orgId, profileId } = requireTenant(request)
    const method = requireManualMethod(request.body?.paymentMethod)
    if (request.body.signatureData !== undefined) {
      await saveInvoiceSignature(orgId, request.params.id, request.body.signatureData)
    }
    const { invoice, alreadyPaid } = await PaymentService.markInvoicePaid({
      orgId, profileId, invoiceId: request.params.id, method, requestId: request.id, source: 'client',
    })
    return {
      success: true,
      data: {
        invoiceId: invoice.id, status: invoice.status, signedAt: invoice.signedAt, signatureUrl: invoice.signatureUrl, alreadyPaid,
      },
    }
  })
}
