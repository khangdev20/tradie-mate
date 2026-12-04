import type Stripe from 'stripe'
import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db, type DbTransaction } from '../config/db'
import { stripe } from '../config/stripe'
import { paymentAttempts, paymentProviderAccounts } from '../db/schema/org-payments'
import { rawWebhooks } from '../db/schema/webhooks'
import { AppError } from '../utils/errors'
import { PaymentService } from './payment.service'
import { upsertTradieSubscriptionAndEmit } from './billing-webhook.service'
import { stripeAccountState } from './stripe-account.service'

const uuid = z.string().uuid()

function subscriptionIdOf(subscription: string | Stripe.Subscription | null) {
  return typeof subscription === 'string' ? subscription : subscription?.id
}

async function fetchBillingSubscription(event: Stripe.Event) {
  if (event.account) return null
  let subscriptionId: string | undefined
  switch (event.type) {
    case 'checkout.session.completed':
      if (event.data.object.mode === 'subscription') subscriptionId = subscriptionIdOf(event.data.object.subscription)
      break
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      subscriptionId = event.data.object.id
      break
    case 'invoice.payment_succeeded':
    case 'invoice.payment_failed':
      subscriptionId = subscriptionIdOf(event.data.object.subscription)
      break
  }
  return subscriptionId ? stripe.subscriptions.retrieve(subscriptionId) : null
}

async function applyStripeEvent(tx: DbTransaction, event: Stripe.Event, subscription: Stripe.Subscription | null) {
  if (event.account) {
    const [mapping] = await tx.execute<{ org_id: string | null }>(
      sql`select app_private.stripe_account_org(${event.account}) as org_id`,
    )
    if (mapping?.org_id) await tx.execute(sql`select set_config('app.current_org_id', ${mapping.org_id}, true)`)
    switch (event.type) {
      case 'account.updated': {
        const account = event.data.object
        if (account.id === event.account) {
          await tx.update(paymentProviderAccounts).set(stripeAccountState(account))
            .where(and(eq(paymentProviderAccounts.provider, 'stripe'), eq(paymentProviderAccounts.externalAccountId, account.id)))
        }
        return
      }
      case 'payment_intent.succeeded':
      case 'payment_intent.canceled': {
        const intent = event.data.object
        const invoiceId = uuid.safeParse(intent.metadata.invoice_id)
        const [account] = await tx.select().from(paymentProviderAccounts)
          .where(and(eq(paymentProviderAccounts.provider, 'stripe'), eq(paymentProviderAccounts.externalAccountId, event.account)))
          .limit(1)
        if (!invoiceId.success || !account) {
          console.warn('Stripe payment verification refused', { eventId: event.id, intentId: intent.id, reason: 'missing invoice metadata or account mapping' })
          throw new AppError('Missing Stripe invoice metadata or account mapping.', 422, 'PAYMENT_MISMATCH')
        }
        if (event.type === 'payment_intent.canceled') {
          const attemptId = uuid.safeParse(intent.metadata.payment_attempt_id)
          await tx.update(paymentAttempts).set({ status: 'canceled', externalId: intent.id, updatedAt: new Date() })
            .where(and(
              eq(paymentAttempts.orgId, account.orgId),
              eq(paymentAttempts.invoiceId, invoiceId.data),
              eq(paymentAttempts.providerAccountId, account.id),
              inArray(paymentAttempts.status, ['created', 'processing']),
              or(eq(paymentAttempts.externalId, intent.id), attemptId.success
                ? and(eq(paymentAttempts.id, attemptId.data), isNull(paymentAttempts.externalId)) : undefined),
            ))
          return
        }
        return PaymentService.verifyAndSettleStripePayment({
          orgId: account.orgId, invoiceId: invoiceId.data, requestId: event.id,
          evidence: { intent, stripeAccount: event.account }, source: 'webhook',
        }, tx)
      }
      default:
        return
    }
  }

  switch (event.type) {
    case 'payment_intent.succeeded': {
      if (event.data.object.metadata.invoice_id || event.data.object.metadata.invoiceId) {
        console.warn('Stripe payment verification refused', { eventId: event.id, reason: 'missing connected account context' })
        throw new AppError('Stripe invoice payment requires a connected account.', 422, 'PAYMENT_MISMATCH')
      }
      return
    }
    case 'checkout.session.completed': {
      if (!subscription) return
      const { metadata } = event.data.object
      await upsertTradieSubscriptionAndEmit(tx, subscription, {
        tradieId: metadata?.tradieId ?? metadata?.tradie_id,
        planCode: metadata?.planCode ?? metadata?.plan_code,
      })
      return
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
    case 'invoice.payment_succeeded':
    case 'invoice.payment_failed':
      if (subscription) await upsertTradieSubscriptionAndEmit(tx, subscription)
      return
    default:
      return
  }
}

export async function processStripeWebhook(id: string) {
  const pending = and(eq(rawWebhooks.id, id), eq(rawWebhooks.provider, 'stripe'), eq(rawWebhooks.status, 'pending'))
  try {
    const [queued] = await db.select({ payload: rawWebhooks.payload }).from(rawWebhooks).where(pending).limit(1)
    if (!queued) return 'skipped'
    const event = queued.payload as Stripe.Event
    const subscription = await fetchBillingSubscription(event)
    const result = await db.transaction(async (tx) => {
      const [row] = await tx.select({ id: rawWebhooks.id }).from(rawWebhooks).where(pending).for('update', { skipLocked: true })
      if (!row) return null
      const settlement = await applyStripeEvent(tx, event, subscription)
      await tx.update(rawWebhooks).set({ status: 'processed', processedAt: new Date(), lastError: null }).where(pending)
      return { settlement }
    })
    if (!result) return 'skipped'
    if (result.settlement) await PaymentService.notifyCardSettlement(result.settlement)
    return 'processed'
  } catch (error) {
    const rejected = error instanceof AppError && error.code === 'PAYMENT_MISMATCH'
    await db.update(rawWebhooks).set({
      status: rejected ? 'failed' : sql`case when ${rawWebhooks.attemptsCount} + 1 >= 5 then 'failed' else 'pending' end`,
      attemptsCount: sql`${rawWebhooks.attemptsCount} + 1`,
      lastError: error instanceof Error ? error.message : String(error),
    }).where(pending)
    return 'failed'
  }
}
