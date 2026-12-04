import type Stripe from 'stripe'
import { and, eq } from 'drizzle-orm'
import { stripe } from '../config/stripe'
import { db } from '../config/db'
import { paymentProviderAccounts } from '../db/schema/org-payments'
import { AppError } from '../utils/errors'
import { findStripeAccount } from './payment.service'

export function stripeAccountState(account: Stripe.Account) {
  const capabilities = []
  if (account.charges_enabled && account.capabilities?.card_payments === 'active') capabilities.push('card_payments')
  if (account.payouts_enabled && account.capabilities?.transfers === 'active') capabilities.push('transfers')
  return { status: capabilities.length ? 'active' : 'pending', capabilities, updatedAt: new Date() }
}

export async function connectOrganisationStripe(orgId: string, email: string | null) {
  const existing = await findStripeAccount(orgId)
  if (existing) {
    const account = await stripe.accounts.retrieve(existing.externalAccountId)
    if ('deleted' in account && account.deleted) {
      throw new AppError('The connected Stripe account was deleted.', 409, 'STRIPE_CONNECT_NOT_READY')
    }
    await db.update(paymentProviderAccounts).set(stripeAccountState(account))
      .where(and(eq(paymentProviderAccounts.id, existing.id), eq(paymentProviderAccounts.orgId, orgId)))
    return account
  }

  const account = await stripe.accounts.create({
    type: 'express',
    country: 'AU',
    email: email || undefined,
    capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
  }, { idempotencyKey: `connect-organisation:${orgId}` })

  await db.insert(paymentProviderAccounts).values({
    orgId, provider: 'stripe', externalAccountId: account.id, isDefault: true, ...stripeAccountState(account),
  }).onConflictDoNothing({ target: [paymentProviderAccounts.provider, paymentProviderAccounts.externalAccountId] })
  return account
}
