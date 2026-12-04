import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireAuth, requireOnboarded } from '../../middleware/auth.middleware'
import { StripeService } from '../../services/stripe.service'
import { EntitlementService } from '../../services/entitlement.service'
import { PaymentService, requireStripeAccount } from '../../services/payment.service'
import { AppError } from '../../utils/errors'
import { requireTenant } from '../../utils/tenant'
import { InternalOrgService } from '../../services/internal-org.service'

const invoiceBody = z.object({ invoiceId: z.string().uuid() })
const confirmBody = invoiceBody.extend({ paymentIntentId: z.string().startsWith('pi_').max(255) })
const reconcileBody = z.object({ invoiceIds: z.array(z.string().uuid()).max(50).optional() })

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body)
  if (!result.success) throw new AppError('Invalid payment request.', 422, 'VALIDATION_ERROR', result.error.issues)
  return result.data
}

async function requireTapToPay(orgId: string) {
  const org = await InternalOrgService.requireActiveOrg(orgId)
  await EntitlementService.requireEntitlement(org.ownerId, 'tapToPayEnabled')
}

export async function paymentRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireAuth)
  fastify.addHook('preHandler', requireOnboarded)

  fastify.post('/connection-token', async (request) => {
    const { orgId } = requireTenant(request)
    await requireTapToPay(orgId)
    const { externalAccountId } = await requireStripeAccount(orgId, 'card_payments')
    const secret = await StripeService.createConnectionToken(externalAccountId)
    return { success: true, data: { secret } }
  })

  fastify.post('/tap-to-pay', async (request) => {
    const { invoiceId } = parseBody(invoiceBody, request.body)
    const { orgId } = requireTenant(request)
    await requireTapToPay(orgId)
    const data = await PaymentService.startStripePayment({ invoiceId, orgId, method: 'card_present', requestId: request.id })
    return { success: true, data }
  })

  fastify.post('/confirm', async (request) => {
    const body = parseBody(confirmBody, request.body)
    const { orgId, profileId } = requireTenant(request)
    const { invoice, alreadyPaid } = await PaymentService.confirmStripePayment({
      ...body, orgId, profileId, requestId: request.id, source: 'client',
    })
    return { success: true, data: { invoiceId: invoice.id, status: invoice.status, alreadyPaid } }
  })

  fastify.post('/record-cash', async (request) => {
    const { invoiceId } = parseBody(invoiceBody, request.body)
    const { orgId, profileId } = requireTenant(request)
    const { invoice } = await PaymentService.markInvoicePaid({
      invoiceId, orgId, profileId, method: 'CASH', source: 'client', requestId: request.id,
    })
    return { success: true, data: { invoiceId: invoice.id, status: invoice.status } }
  })

  fastify.post('/reconcile', async (request) => {
    const { invoiceIds } = parseBody(reconcileBody, request.body ?? {})
    const { orgId } = requireTenant(request)
    const results = await PaymentService.reconcile(orgId, request.id, invoiceIds)
    return { success: true, data: { results } }
  })
}
