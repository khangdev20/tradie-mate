import Stripe from 'stripe'
import { eq } from 'drizzle-orm'
import { db, type DB } from '../config/db'
import { tradieSubscriptions, subscriptionPlans } from '../db/schema/subscriptions'
import { redis } from '../utils/redis'
import { OutboxService } from './outbox.service'

type Tx = Parameters<Parameters<DB['transaction']>[0]>[0]
type Executor = DB | Tx

type SubscriptionStatus = 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED' | 'INCOMPLETE'

const IDEMPOTENCY_TTL_SECONDS = 60 * 60 * 72

export async function isBillingEventProcessed(eventId: string): Promise<boolean> {
  const key = `stripe:billing:event:${eventId}`
  return (await redis.get(key)) === '1'
}

export async function markBillingEventProcessed(eventId: string): Promise<void> {
  const key = `stripe:billing:event:${eventId}`
  await redis.set(key, '1', 'EX', IDEMPOTENCY_TTL_SECONDS)
}

export async function upsertTradieSubscription(
  subscription: Stripe.Subscription,
  fallback?: { tradieId?: string | null; planCode?: string | null },
  exec: Executor = db
) {
  const subscriptionAny = subscription as Stripe.Subscription & {
    current_period_start?: number
    current_period_end?: number
    trial_end?: number | null
  }

  const stripeSubscriptionId = subscription.id
  const stripeCustomerId =
    typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id
  const priceId = subscription.items.data[0]?.price.id
  const metadata = subscription.metadata ?? {}

  const planCode = metadata.planCode ?? metadata.plan_code ?? fallback?.planCode ?? (await getPlanCodeForPrice(priceId, exec))
  const tradieId =
    metadata.tradieId ?? metadata.tradie_id ?? fallback?.tradieId ?? (await getTradieIdForCustomer(stripeCustomerId, exec))

  if (!planCode || !tradieId) {
    console.warn(
      `[billing] Could not resolve tradie/plan for customer=${stripeCustomerId} sub=${stripeSubscriptionId}`
    )
    return { changed: false as const, tradieId: null }
  }

  const values = {
    tradieId,
    planCode,
    status: mapStripeSubscriptionStatus(subscription.status),
    stripeCustomerId,
    stripeSubscriptionId,
    trialEndsAt: subscription.trial_end ? new Date(subscription.trial_end * 1000) : null,
    currentPeriodStart: subscriptionAny.current_period_start
      ? new Date(subscriptionAny.current_period_start * 1000)
      : null,
    currentPeriodEnd: subscriptionAny.current_period_end
      ? new Date(subscriptionAny.current_period_end * 1000)
      : null,
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    updatedAt: new Date(),
  }

  const [existingBySub] = await exec
    .select()
    .from(tradieSubscriptions)
    .where(eq(tradieSubscriptions.stripeSubscriptionId, stripeSubscriptionId))
    .limit(1)

  if (existingBySub) {
    await exec.update(tradieSubscriptions).set(values).where(eq(tradieSubscriptions.id, existingBySub.id))
    return { changed: true as const, tradieId }
  }

  const [existingByTradie] = await exec
    .select()
    .from(tradieSubscriptions)
    .where(eq(tradieSubscriptions.tradieId, tradieId))
    .limit(1)

  if (existingByTradie) {
    await exec.update(tradieSubscriptions).set(values).where(eq(tradieSubscriptions.id, existingByTradie.id))
    return { changed: true as const, tradieId }
  }

  await exec.insert(tradieSubscriptions).values(values)
  return { changed: true as const, tradieId }
}

/**
 * Upsert the subscription and emit `entitlements.changed` in the same transaction
 * (ADR-0007). The data change and event are atomic. Use this for all Stripe webhooks
 * in place of calling upsertTradieSubscription directly.
 */
export async function upsertTradieSubscriptionAndEmit(
  subscription: Stripe.Subscription,
  fallback?: { tradieId?: string | null; planCode?: string | null }
) {
  return db.transaction(async (tx) => {
    const result = await upsertTradieSubscription(subscription, fallback, tx)
    if (result && typeof result === 'object' && result.tradieId) {
      await OutboxService.emitEntitlementsChangedForTradie(tx, result.tradieId)
    }
    return result
  })
}

/**
 * Update the subscription status by stripeSubscriptionId and emit entitlements.changed
 * in the same transaction (ADR-0007). Used for deletion and invoice paid|failed events.
 */
export async function updateSubscriptionStatusByStripeIdAndEmit(
  stripeSubscriptionId: string,
  values: { status: SubscriptionStatus; cancelAtPeriodEnd?: boolean }
) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(tradieSubscriptions)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(tradieSubscriptions.stripeSubscriptionId, stripeSubscriptionId))
      .returning({ tradieId: tradieSubscriptions.tradieId })
    if (row?.tradieId) {
      await OutboxService.emitEntitlementsChangedForTradie(tx, row.tradieId)
    }
    return row ?? null
  })
}

async function getPlanCodeForPrice(priceId: string | undefined, exec: Executor = db) {
  if (!priceId) return null

  const [plan] = await exec
    .select()
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.stripePriceId, priceId))
    .limit(1)

  return plan?.code ?? null
}

async function getTradieIdForCustomer(stripeCustomerId: string, exec: Executor = db) {
  const [subscription] = await exec
    .select()
    .from(tradieSubscriptions)
    .where(eq(tradieSubscriptions.stripeCustomerId, stripeCustomerId))
    .limit(1)

  return subscription?.tradieId ?? null
}

function mapStripeSubscriptionStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
  switch (status) {
    case 'trialing':
      return 'TRIALING'
    case 'active':
      return 'ACTIVE'
    case 'past_due':
    case 'unpaid':
      return 'PAST_DUE'
    case 'canceled':
      return 'CANCELED'
    default:
      return 'INCOMPLETE'
  }
}
