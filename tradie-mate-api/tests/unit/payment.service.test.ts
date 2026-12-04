import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryChain } from '../helpers/query-chain'

const mocks = vi.hoisted(() => ({
  select: vi.fn(), insert: vi.fn(), update: vi.fn(), transaction: vi.fn(),
  retrieve: vi.fn(), notify: vi.fn(),
}))
vi.mock('../../src/config/db', () => ({ db: mocks }))
vi.mock('../../src/config/stripe', () => ({ stripe: { paymentIntents: { retrieve: mocks.retrieve } } }))
vi.mock('../../src/services/notification.service', () => ({ NotificationService: { notifyTradie: mocks.notify } }))

import { PaymentService } from '../../src/services/payment.service'
import { paymentEvents } from '../../src/db/schema/financials'
import { paymentLedger } from '../../src/db/schema/org-payments'

const input = { orgId: 'org-1', invoiceId: 'inv-1', requestId: 'req-1', source: 'client' as const }
const unpaid = { id: 'inv-1', tradieId: 'tradie-1', status: 'SENT', totalCents: 22000, paidCents: 0 }

beforeEach(() => {
  vi.resetAllMocks()
  mocks.transaction.mockImplementation(callback => callback(mocks))
  mocks.insert.mockReturnValue(queryChain(undefined))
})

describe('manual settlement', () => {
  it('writes the ledger and event without sending a card notification', async () => {
    mocks.select.mockReturnValueOnce(queryChain([unpaid])).mockReturnValueOnce(queryChain([]))
    mocks.update.mockReturnValueOnce(queryChain([{ ...unpaid, status: 'PAID' }]))

    const result = await PaymentService.markInvoicePaid({ ...input, method: 'CASH' })

    expect(result).toMatchObject({ invoice: { status: 'PAID' }, alreadyPaid: false })
    expect(mocks.insert.mock.calls.map(([table]) => table)).toEqual([paymentLedger, paymentEvents])
    expect(mocks.notify).not.toHaveBeenCalled()
  })

  it('replays a completed manual settlement without writes', async () => {
    mocks.select.mockReturnValueOnce(queryChain([{ ...unpaid, status: 'PAID', paymentMethod: 'CASH' }]))
    await expect(PaymentService.markInvoicePaid({ ...input, method: 'CASH' })).resolves.toMatchObject({ alreadyPaid: true })
    expect(mocks.insert).not.toHaveBeenCalled()
  })

  it('returns 404 for an invoice outside the active organisation', async () => {
    mocks.select.mockReturnValueOnce(queryChain([]))
    await expect(PaymentService.markInvoicePaid({ ...input, method: 'CASH' })).rejects.toMatchObject({ statusCode: 404 })
    expect(mocks.insert).not.toHaveBeenCalled()
  })

  it('refuses cash while a card attempt is open', async () => {
    mocks.select.mockReturnValueOnce(queryChain([unpaid])).mockReturnValueOnce(queryChain([{ id: 'attempt-1' }]))
    await expect(PaymentService.markInvoicePaid({ ...input, method: 'CASH' })).rejects.toMatchObject({ code: 'PAYMENT_IN_PROGRESS' })
    expect(mocks.insert).not.toHaveBeenCalled()
  })
})

describe('Stripe confirmation', () => {
  it.each([
    ['requires_payment_method', { invoice_id: 'inv-1' }, 'PAYMENT_NOT_COMPLETE'],
    ['succeeded', {}, 'PAYMENT_MISMATCH'],
    ['succeeded', { invoice_id: 'inv-other' }, 'PAYMENT_MISMATCH'],
  ])('refuses status %s with metadata %j', async (status, metadata, code) => {
    const lookup = queryChain([{ account: 'acct_1' }])
    lookup.innerJoin = () => lookup
    mocks.select.mockReturnValueOnce(lookup)
    mocks.retrieve.mockResolvedValueOnce({ id: 'pi_1', status, metadata })
    await expect(PaymentService.confirmStripePayment({ ...input, paymentIntentId: 'pi_1' })).rejects.toMatchObject({ code })
    expect(mocks.retrieve).toHaveBeenCalledWith('pi_1', {}, { stripeAccount: 'acct_1' })
    expect(mocks.insert).not.toHaveBeenCalled()
  })
})
