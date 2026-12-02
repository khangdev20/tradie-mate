import { and, eq } from 'drizzle-orm'
import type { StartPaymentBody } from '@tradiemate/contracts'
import { db } from '../config/db'
import { invoices } from '../db/schema/invoices'
import { subscriptionPlans, tradieSubscriptions } from '../db/schema/subscriptions'
import { tradies } from '../db/schema/tradies'
import { StripeService } from './stripe.service'
import { PaymentService } from './payment.service'
import type { ResolvedOrg } from './internal-org.service'
import { AppError } from '../utils/errors'
import { stripe } from '../config/stripe'

async function linkStripeCustomer(tradieId: string, stripeCustomerId: string) {
  const [existing] = await db
    .select()
    .from(tradieSubscriptions)
    .where(eq(tradieSubscriptions.tradieId, tradieId))
    .limit(1)

  if (existing) {
    await db
      .update(tradieSubscriptions)
      .set({ stripeCustomerId, updatedAt: new Date() })
      .where(eq(tradieSubscriptions.id, existing.id))
    return
  }

  await db.insert(tradieSubscriptions).values({
    tradieId,
    planCode: 'FREE',
    status: 'INCOMPLETE',
    stripeCustomerId,
    createdAt: new Date(),
    updatedAt: new Date(),
  })
}

export class InternalPaymentService {
  static async start(org: ResolvedOrg, body: StartPaymentBody): Promise<{ clientSecret?: string; url?: string }> {
    if (body.purpose === 'invoice') {
      const [invoice] = await db
        .select()
        .from(invoices)
        .where(eq(invoices.id, body.invoiceId))
        .limit(1)

      if (!invoice) {
        throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
      }
      if (invoice.orgId ? invoice.orgId !== org.orgId : invoice.tradieId !== org.ownerId) {
        throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
      }

      const intent = await StripeService.createPaymentIntent(invoice.totalCents, invoice.id)
      await PaymentService.recordEvent({
        invoiceId: invoice.id,
        tradieId: org.ownerId,
        eventType: 'payment_intent_created',
        source: 'client',
        stripePaymentIntentId: intent.paymentIntentId,
      })
      return { clientSecret: intent.clientSecret ?? undefined }
    }

    const [tradie] = await db.select().from(tradies).where(eq(tradies.id, org.ownerId)).limit(1)
    if (!tradie) throw new AppError('Organisation owner not found.', 404, 'ORG_NOT_FOUND')

    const stripeCustomerId = await StripeService.getOrCreateCustomer(
      tradie.email || `${tradie.id}@tradiemate.com.au`,
      `${tradie.firstName ?? ''} ${tradie.lastName ?? ''}`.trim() || org.name,
    )
    await linkStripeCustomer(tradie.id, stripeCustomerId)

    if (body.purpose === 'plan') {
      const [plan] = await db
        .select()
        .from(subscriptionPlans)
        .where(eq(subscriptionPlans.code, body.planCode))
        .limit(1)
      if (!plan) throw new AppError('Plan not found.', 404, 'PLAN_NOT_FOUND')

      const url = await StripeService.createCheckoutSession(
        plan.stripePriceId,
        stripeCustomerId,
        body.successUrl,
        body.cancelUrl,
        { tradieId: tradie.id, planCode: body.planCode },
      )
      if (!url) throw new AppError('Checkout session missing URL.', 502, 'STRIPE_ERROR')
      return { url }
    }

    // template — one-time Stripe Checkout; entitlement arrives later via entitlements.changed
    const amountCents = body.amountCents ?? 1500
    const session = await stripe.checkout.sessions.create({
      customer: stripeCustomerId,
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'aud',
            unit_amount: amountCents,
            product_data: {
              name: `Website template ${body.templateId}`,
            },
          },
        },
      ],
      success_url: body.successUrl,
      cancel_url: body.cancelUrl,
      metadata: {
        tradieId: tradie.id,
        orgId: org.orgId,
        templateId: body.templateId,
        purpose: 'template',
      },
    }, {
      idempotencyKey: `template:${org.orgId}:${body.templateId}`,
    })

    if (!session.url) throw new AppError('Checkout session missing URL.', 502, 'STRIPE_ERROR')
    return { url: session.url }
  }
}
