import type Stripe from 'stripe'
import { and, eq, inArray, isNotNull, isNull, or } from 'drizzle-orm'
import { db, type DbTransaction } from '../config/db'
import { stripe } from '../config/stripe'
import { invoices } from '../db/schema/invoices'
import { paymentEvents } from '../db/schema/financials'
import { paymentAttempts, paymentLedger, paymentProviderAccounts } from '../db/schema/org-payments'
import { AppError } from '../utils/errors'
import { uuidV7 } from '../utils/uuid-v7'
import { NotificationService } from './notification.service'
import { StripeService } from './stripe.service'
import { PartnerWebhookService } from './partner-webhook.service'
import { formatAUD } from '../utils/currency'

export type PaymentEventSource = 'client' | 'webhook' | 'reconciliation' | 'offline_sync'
type ManualMethod = 'CASH' | 'BANK_TRANSFER'
type CardMethod = 'STRIPE_TAP_TO_PAY' | 'STRIPE_CARD'
type Invoice = typeof invoices.$inferSelect
type Attempt = typeof paymentAttempts.$inferSelect
type SettlementActor = { orgId: string; profileId?: string; requestId: string }
type PaymentScope = { invoiceId: string; orgId: string }
type Settlement = { invoice: Invoice; alreadyPaid: boolean }
type StripeEvidence = { intent: Stripe.PaymentIntent; stripeAccount: string | null | undefined }
const openStatuses: Attempt['status'][] = ['created', 'processing']

export function requireManualMethod(value: unknown): ManualMethod {
  if (value !== 'CASH' && value !== 'BANK_TRANSFER') {
    throw new AppError('Choose cash or bank transfer. Card payments require Stripe confirmation.', 422, 'MANUAL_PAYMENT_REQUIRED')
  }
  return value
}

const invoiceInOrg = (scope: PaymentScope) => and(eq(invoices.id, scope.invoiceId), eq(invoices.orgId, scope.orgId))
const openAttempt = (scope: PaymentScope) => and(
  eq(paymentAttempts.orgId, scope.orgId),
  eq(paymentAttempts.invoiceId, scope.invoiceId),
  inArray(paymentAttempts.status, openStatuses),
)

async function lockInvoice(tx: DbTransaction, scope: PaymentScope) {
  const [invoice] = await tx.select().from(invoices).where(invoiceInOrg(scope)).for('update')
  if (!invoice) throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
  return invoice
}

export async function findStripeAccount(orgId: string) {
  const [account] = await db.select().from(paymentProviderAccounts).where(and(
    eq(paymentProviderAccounts.orgId, orgId),
    eq(paymentProviderAccounts.provider, 'stripe'),
    eq(paymentProviderAccounts.isDefault, true),
  )).limit(1)
  return account
}

export async function requireStripeAccount(orgId: string, capability: 'card_payments' | 'transfers') {
  const account = await findStripeAccount(orgId)
  if (!account) throw new AppError('Connect a Stripe account for this organisation.', 409, 'STRIPE_CONNECT_NOT_CONFIGURED')
  if (account.status !== 'active' || !account.capabilities.includes(capability)) {
    throw new AppError('Complete Stripe setup for this organisation.', 409, 'STRIPE_CONNECT_NOT_READY')
  }
  return account
}

function rejectStripePayment(reason: string, intentId: string, invoiceId?: string): never {
  console.warn('Stripe payment verification refused', { reason, intentId, invoiceId })
  throw new AppError('Stripe payment could not be verified for this invoice.', 422, 'PAYMENT_MISMATCH')
}

export class PaymentService {
  static async startStripePayment(params: PaymentScope & {
    requestId: string
    method: 'card' | 'card_present'
  }) {
    const account = await requireStripeAccount(params.orgId, 'card_payments')
    const attempt = await db.transaction(async (tx) => {
      const invoice = await lockInvoice(tx, params)
      if (invoice.status === 'PAID' || invoice.status === 'VOID' || invoice.totalCents <= invoice.paidCents) {
        throw new AppError('This invoice is no longer payable.', 409, 'INVOICE_NOT_PAYABLE')
      }
      const [existing] = await tx.select().from(paymentAttempts).where(openAttempt(params)).limit(1)
      if (existing) return existing
      const [created] = await tx.insert(paymentAttempts).values({
        orgId: params.orgId,
        invoiceId: invoice.id,
        providerAccountId: account.id,
        provider: 'stripe',
        method: params.method,
        amountCents: invoice.totalCents - invoice.paidCents,
        currency: invoice.currency,
        requestId: params.requestId,
      }).returning()
      return created
    })

    if (attempt.providerAccountId !== account.id || attempt.method !== params.method) {
      throw new AppError('Resolve the current payment attempt before starting another.', 409, 'PAYMENT_IN_PROGRESS')
    }

    // After Stripe's idempotency window a create call could create a second intent.
    if (!attempt.externalId && Date.now() - attempt.createdAt.getTime() >= 23 * 60 * 60_000) {
      throw new AppError('This payment needs reconciliation before it can be retried.', 409, 'PAYMENT_IN_PROGRESS')
    }

    const stripeAccount = account.externalAccountId
    const intent = attempt.externalId
      ? await stripe.paymentIntents.retrieve(attempt.externalId, {}, { stripeAccount })
      : await StripeService.createPaymentIntent({
        stripeAccount,
        invoiceId: params.invoiceId,
        attemptId: attempt.id,
        amountCents: attempt.amountCents,
        currency: attempt.currency,
        method: params.method,
      })

    if (intent.metadata.invoice_id !== params.invoiceId || intent.metadata.payment_attempt_id !== attempt.id ||
      intent.amount !== attempt.amountCents || intent.currency.toUpperCase() !== attempt.currency.toUpperCase() ||
      intent.transfer_data != null) {
      rejectStripePayment('intent reservation does not match', intent.id, params.invoiceId)
    }

    await db.transaction(async (tx) => {
      const invoice = await lockInvoice(tx, params)
      const [linked] = await tx.update(paymentAttempts)
        .set({ externalId: intent.id, status: intent.status === 'canceled' ? 'canceled' : 'processing', updatedAt: new Date() })
        .where(and(eq(paymentAttempts.id, attempt.id), inArray(paymentAttempts.status, openStatuses), isNull(paymentAttempts.externalId)))
        .returning({ id: paymentAttempts.id })

      if (linked && invoice.status !== 'PAID') {
        await tx.insert(paymentEvents).values({
          orgId: params.orgId,
          invoiceId: invoice.id,
          tradieId: invoice.tradieId,
          eventType: 'payment_intent_created',
          source: 'client',
          stripePaymentIntentId: intent.id,
        })
      } else if (intent.status === 'canceled') {
        await tx.update(paymentAttempts).set({ status: 'canceled', updatedAt: new Date() })
          .where(and(eq(paymentAttempts.id, attempt.id), inArray(paymentAttempts.status, openStatuses)))
      }
    })

    if (intent.status === 'canceled') {
      throw new AppError('The previous attempt was cancelled. Start payment again.', 409, 'PAYMENT_CANCELLED')
    }
    if (intent.status === 'succeeded' || intent.status === 'processing') {
      if (intent.status === 'succeeded') {
        await this.verifyAndSettleStripePayment({
          ...params, evidence: { intent, stripeAccount }, source: 'reconciliation',
        })
      }
      throw new AppError('Check the current payment status before trying again.', 409, 'PAYMENT_CONFIRMATION_REQUIRED')
    }

    return { clientSecret: intent.client_secret, paymentIntentId: intent.id }
  }

  static async markInvoicePaid(params: PaymentScope & SettlementActor & {
    method: ManualMethod
    source: 'client' | 'offline_sync'
  }): Promise<Settlement> {
    const method = requireManualMethod(params.method)
    return db.transaction(async (tx) => {
      const invoice = await lockInvoice(tx, params)
      if (invoice.status === 'PAID') {
        if (invoice.paymentMethod !== method) {
          throw new AppError('Invoice was settled using another payment method.', 409, 'PAYMENT_ALREADY_SETTLED')
        }
        return { invoice, alreadyPaid: true }
      }
      const [pendingCard] = await tx.select({ id: paymentAttempts.id }).from(paymentAttempts)
        .where(openAttempt(params)).limit(1)
      if (pendingCard) throw new AppError('Resolve the card payment before recording a manual payment.', 409, 'PAYMENT_IN_PROGRESS')
      return this.settle(tx, invoice, {
        ...params, method,
        externalId: `invoice:${invoice.id}`,
      })
    })
  }

  static async confirmStripePayment(params: PaymentScope & SettlementActor & {
    paymentIntentId: string
    source: 'client' | 'reconciliation'
  }) {
    const [attempt] = await db.select({ account: paymentProviderAccounts.externalAccountId })
      .from(paymentAttempts)
      .innerJoin(paymentProviderAccounts, and(
        eq(paymentProviderAccounts.id, paymentAttempts.providerAccountId),
        eq(paymentProviderAccounts.orgId, paymentAttempts.orgId),
      ))
      .where(and(eq(paymentAttempts.orgId, params.orgId), eq(paymentAttempts.invoiceId, params.invoiceId),
        eq(paymentAttempts.externalId, params.paymentIntentId), eq(paymentAttempts.provider, 'stripe')))
      .limit(1)
    if (!attempt) rejectStripePayment('attempt not found for organisation', params.paymentIntentId, params.invoiceId)

    const intent = await stripe.paymentIntents.retrieve(params.paymentIntentId, {}, { stripeAccount: attempt.account })
    return this.verifyAndSettleStripePayment({ ...params, evidence: { intent, stripeAccount: attempt.account } })
  }

  static async verifyAndSettleStripePayment(params: SettlementActor & {
    invoiceId: string
    evidence: StripeEvidence
    source: PaymentEventSource
  }, tx?: DbTransaction): Promise<Settlement> {
    const { intent, stripeAccount } = params.evidence
    if (intent.status !== 'succeeded') {
      throw new AppError('Stripe has not confirmed this payment.', 422, 'PAYMENT_NOT_COMPLETE')
    }
    if (intent.metadata.invoice_id !== params.invoiceId || !stripeAccount || intent.transfer_data != null) {
      rejectStripePayment('invoice metadata or account context mismatch', intent.id, params.invoiceId)
    }

    const settle = async (executor: DbTransaction) => {
      const invoice = await lockInvoice(executor, params).catch((error: unknown) => {
        if (params.source === 'webhook' && error instanceof AppError && error.code === 'INVOICE_NOT_FOUND') {
          rejectStripePayment('invoice does not belong to the connected account', intent.id, params.invoiceId)
        }
        throw error
      })
      const attemptId = intent.metadata.payment_attempt_id
      const reservation = (attemptId && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(attemptId))
        ? and(eq(paymentAttempts.id, attemptId), isNull(paymentAttempts.externalId))
        : undefined
      const [row] = await executor
        .select({ attempt: paymentAttempts, account: paymentProviderAccounts.externalAccountId })
        .from(paymentAttempts)
        .innerJoin(paymentProviderAccounts, and(
          eq(paymentProviderAccounts.id, paymentAttempts.providerAccountId),
          eq(paymentProviderAccounts.orgId, paymentAttempts.orgId),
        ))
        .where(and(eq(paymentAttempts.invoiceId, invoice.id), eq(paymentAttempts.orgId, params.orgId),
          eq(paymentAttempts.provider, 'stripe'), or(eq(paymentAttempts.externalId, intent.id), reservation)))
        .limit(1)

      if (!row || row.account !== stripeAccount || (attemptId && row.attempt.id !== attemptId)) {
        rejectStripePayment('connected account or attempt mismatch', intent.id, invoice.id)
      }
      if (intent.currency.toUpperCase() !== invoice.currency.toUpperCase() ||
        intent.currency.toUpperCase() !== row.attempt.currency.toUpperCase() ||
        intent.amount_received !== row.attempt.amountCents) {
        rejectStripePayment('amount or currency mismatch', intent.id, invoice.id)
      }

      if (invoice.status === 'PAID' && invoice.stripePaymentIntentId === intent.id && row.attempt.status === 'succeeded') {
        return { invoice, alreadyPaid: true }
      }
      if (invoice.status === 'PAID' || invoice.status === 'VOID' ||
        !openStatuses.includes(row.attempt.status) || intent.amount_received !== invoice.totalCents - invoice.paidCents) {
        rejectStripePayment('invoice already settled, cancelled, or amount due changed', intent.id, invoice.id)
      }

      return this.settle(executor, invoice, {
        ...params,
        method: row.attempt.method === 'card_present' ? 'STRIPE_TAP_TO_PAY' : 'STRIPE_CARD',
        attempt: row.attempt,
        externalId: intent.id,
      })
    }

    if (tx) return settle(tx)
    const result = await db.transaction(settle)
    await this.notifyCardSettlement(result)
    return result
  }

  private static async settle(tx: DbTransaction, invoice: Invoice, params: SettlementActor & {
    method: ManualMethod | CardMethod
    attempt?: Attempt
    externalId: string
    source: PaymentEventSource
  }): Promise<Settlement> {
    const amountCents = invoice.totalCents - invoice.paidCents
    if (invoice.status === 'VOID' || amountCents < 0) {
      throw new AppError('This invoice is no longer payable.', 409, 'INVOICE_NOT_PAYABLE')
    }

    const provider = params.attempt ? 'stripe' : 'manual'
    await tx.insert(paymentLedger).values({
      id: uuidV7(),
      orgId: params.orgId,
      invoiceId: invoice.id,
      kind: params.attempt ? 'charge' : params.method === 'CASH' ? 'cash' : 'bank_transfer',
      amountCents,
      gstCents: invoice.gstCents,
      currency: invoice.currency,
      provider,
      externalId: params.externalId,
      attemptId: params.attempt?.id,
      recordedByProfileId: params.profileId,
      requestId: params.requestId,
    })

    if (params.attempt) {
      await tx.update(paymentAttempts)
        .set({ status: 'succeeded', externalId: params.externalId, updatedAt: new Date() })
        .where(eq(paymentAttempts.id, params.attempt.id))
    }

    const now = new Date()
    const intentId = params.attempt ? params.externalId : null
    const [updated] = await tx.update(invoices).set({
      status: 'PAID',
      paidAt: now,
      paidCents: invoice.totalCents,
      paymentMethod: params.method,
      stripePaymentIntentId: intentId,
      lockedAt: now,
      updatedAt: now,
    }).where(invoiceInOrg({ invoiceId: invoice.id, orgId: params.orgId })).returning()

    await tx.insert(paymentEvents).values({
      orgId: params.orgId,
      invoiceId: invoice.id,
      tradieId: invoice.tradieId,
      source: params.source,
      eventType: params.attempt
        ? params.source === 'webhook' ? 'webhook_succeeded' : params.source === 'reconciliation' ? 'reconciliation' : 'client_confirmed'
        : params.method === 'CASH' ? 'offline_cash_recorded' : 'manual_payment_recorded',
      stripePaymentIntentId: intentId,
    })
    try {
      await PartnerWebhookService.enqueue(tx, {
        orgId: params.orgId,
        type: 'invoice.paid',
        data: {
          invoiceId: invoice.id,
          totalCents: invoice.totalCents,
          method: params.method,
        },
        eventId: invoice.id,
      })
    } catch {
      // Partner webhooks are best-effort; settlement must not roll back on delivery fan-out.
    }
    return { invoice: updated, alreadyPaid: false }
  }

  static async reconcile(orgId: string, requestId: string, invoiceIds?: string[]) {
    const pending = await db.select({
      invoiceId: paymentAttempts.invoiceId,
      externalId: paymentAttempts.externalId,
      status: invoices.status,
    }).from(paymentAttempts)
      .innerJoin(invoices, and(eq(invoices.orgId, paymentAttempts.orgId), eq(invoices.id, paymentAttempts.invoiceId)))
      .where(and(eq(paymentAttempts.orgId, orgId), inArray(paymentAttempts.status, openStatuses),
        isNotNull(paymentAttempts.externalId), invoiceIds?.length ? inArray(paymentAttempts.invoiceId, invoiceIds) : undefined))
      .orderBy(paymentAttempts.updatedAt)
      .limit(50)

    const results: Array<{ invoiceId: string; status: Invoice['status']; reconciled: boolean }> = []
    for (const attempt of pending) {
      if (!attempt.externalId) continue
      try {
        const { invoice } = await this.confirmStripePayment({
          orgId, invoiceId: attempt.invoiceId, requestId, paymentIntentId: attempt.externalId, source: 'reconciliation',
        })
        results.push({ invoiceId: invoice.id, status: invoice.status, reconciled: true })
      } catch {
        // Rotate unresolved attempts so a backlog cannot starve more recent payments.
        await db.update(paymentAttempts).set({ updatedAt: new Date() })
          .where(and(eq(paymentAttempts.orgId, orgId), eq(paymentAttempts.externalId, attempt.externalId),
            inArray(paymentAttempts.status, openStatuses)))
        results.push({ invoiceId: attempt.invoiceId, status: attempt.status, reconciled: false })
      }
    }
    const remainingIds = invoiceIds?.filter((id) => !results.some((result) => result.invoiceId === id))
    if (remainingIds?.length) {
      const remaining = await db.select({ invoiceId: invoices.id, status: invoices.status }).from(invoices)
        .where(and(eq(invoices.orgId, orgId), inArray(invoices.id, remainingIds)))
      results.push(...remaining.map((invoice) => ({ ...invoice, reconciled: invoice.status === 'PAID' })))
    }
    return results
  }

  static async notifyCardSettlement({ invoice, alreadyPaid }: Settlement) {
    if (alreadyPaid) return
    await NotificationService.notifyTradie(invoice.tradieId, {
      type: 'PAYMENT_RECEIVED',
      title: 'Payment received',
      body: `${formatAUD(invoice.totalCents)} paid for ${invoice.invoiceNumber}`,
      data: { invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber },
    })
  }
}
