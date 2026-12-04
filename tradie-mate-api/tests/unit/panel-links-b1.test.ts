import { describe, expect, it } from 'vitest'
import {
  customerJobSchema,
  cursorPageSchema,
  invoiceListItemSchema,
  overviewSchema,
  quoteListItemSchema,
  reviewListItemSchema,
  reviewsSummarySchema,
  scheduleResponseSchema,
} from '@tradiemate/contracts'
import { licenceStatus, paymentMethodOf, ratingDistribution } from '../../src/services/internal-facade.service'

/** ADR-0042 step B1 "Links and identity": pure helpers and contract compatibility. */

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`
const NOW = new Date('2026-12-05T02:00:00Z')
const days = (n: number) => new Date(NOW.getTime() + n * 86_400_000)

describe('paymentMethodOf', () => {
  it('maps stored payment methods to the four Panel words', () => {
    expect(paymentMethodOf('STRIPE_CARD')).toBe('card')
    expect(paymentMethodOf('STRIPE_TAP_TO_PAY')).toBe('card')
    expect(paymentMethodOf('CASH')).toBe('cash')
    expect(paymentMethodOf('BANK_TRANSFER')).toBe('bank_transfer')
    expect(paymentMethodOf('SQUARE')).toBe('other')
    expect(paymentMethodOf(null)).toBeNull()
  })
})

describe('licenceStatus', () => {
  const doc = (docType: string, status: string, expiresAt: Date | null) => ({ docType, status, expiresAt })

  it('none_on_file when no live licence or insurance is stored', () => {
    expect(licenceStatus([], NOW)).toEqual({ status: 'none_on_file', expiresAt: null })
    // Pending and rejected uploads never grant cover; other document types do not count.
    expect(licenceStatus([
      doc('TRADE_LICENCE', 'PENDING', days(300)),
      doc('TRADE_LICENCE', 'REJECTED', days(300)),
      doc('WHITE_CARD', 'VERIFIED', days(300)),
    ], NOW)).toEqual({ status: 'none_on_file', expiresAt: null })
  })

  it('ok when every live document runs past 60 days; reports the earliest expiry', () => {
    expect(licenceStatus([
      doc('TRADE_LICENCE', 'VERIFIED', days(200)),
      doc('PUBLIC_LIABILITY_INSURANCE', 'VERIFIED', days(90)),
    ], NOW)).toEqual({ status: 'ok', expiresAt: days(90).toISOString() })
    expect(licenceStatus([doc('TRADE_LICENCE', 'VERIFIED', null)], NOW)).toEqual({ status: 'ok', expiresAt: null })
  })

  it('expiring when a live document ends within 60 days', () => {
    expect(licenceStatus([doc('TRADE_LICENCE', 'EXPIRING_SOON', days(60))], NOW))
      .toEqual({ status: 'expiring', expiresAt: days(60).toISOString() })
    expect(licenceStatus([doc('TRADE_LICENCE', 'VERIFIED', days(61))], NOW).status).toBe('ok')
  })

  it('blocked by the same rule as assignment: expired status or expiry already passed', () => {
    expect(licenceStatus([doc('TRADE_LICENCE', 'EXPIRED', days(30))], NOW).status).toBe('blocked')
    expect(licenceStatus([
      doc('TRADE_LICENCE', 'VERIFIED', days(-1)),
      doc('PUBLIC_LIABILITY_INSURANCE', 'VERIFIED', days(200)),
    ], NOW)).toEqual({ status: 'blocked', expiresAt: days(-1).toISOString() })
  })
})

describe('ratingDistribution', () => {
  it('returns counts for 5, 4, 3, 2 and 1 stars, zero-filled', () => {
    expect(ratingDistribution([])).toEqual([0, 0, 0, 0, 0])
    expect(ratingDistribution([{ rating: 5, count: 7 }, { rating: 1, count: 2 }, { rating: 3, count: '4' }]))
      .toEqual([7, 0, 4, 0, 2])
  })
})

describe('B1 contracts', () => {
  it('older Core payloads without the new fields still parse (newer Panel, older Core)', () => {
    expect(quoteListItemSchema.parse({
      id: uuid('1'), customerName: 'Sam', state: 'opened', totalCents: 1, openedCount: 1, sentAt: null, lastOpenedAt: null,
    })).toBeTruthy()
    expect(invoiceListItemSchema.parse({
      id: uuid('1'), number: 'INV-1', status: 'PAID', totalCents: 1, gstCents: 0, customerName: null, dueAt: null, paidAt: null,
    })).toBeTruthy()
    expect(reviewListItemSchema.parse({
      id: uuid('1'), rating: 5, body: null, customerName: null, reply: null, createdAt: '2026-12-01T00:00:00Z', profileId: null,
    })).toBeTruthy()
    expect(reviewsSummarySchema.parse({ averageRating: null, count: 0, needsReplyCount: 0 })).toBeTruthy()
    expect(scheduleResponseSchema.parse({
      from: '2026-12-01', to: '2026-12-07',
      days: [{ day: '2026-12-01', people: [{ profileId: uuid('2'), name: 'Dave', jobs: [{ jobId: uuid('3'), title: 'Tap', suburb: null, status: 'UPCOMING', scheduledAt: null }] }] }],
      unassigned: [{ jobId: uuid('4'), title: 'Tap', suburb: null, scheduledAt: null, status: 'UPCOMING' }],
    })).toBeTruthy()
    expect(overviewSchema.parse({
      money: { owedCents: 0, overdueCents: 0, paidThisMonthCents: 0, gstCents: 0, nextPayoutCents: null, nextPayoutAt: null, keepForBasCents: 0 },
      today: [],
      needsAttention: [{ kind: 'quote_stale', id: uuid('5'), label: 'A quote has had no answer' }],
      recentPayments: [{ invoiceId: uuid('6'), amountCents: 1, paidAt: '2026-12-01T00:00:00Z', customerName: null }],
    })).toBeTruthy()
  })

  it('new fields parse with their declared types', () => {
    const schedule = scheduleResponseSchema.parse({
      from: '2026-12-01', to: '2026-12-07', days: [],
      unassigned: [{ jobId: uuid('4'), title: 'Tap', suburb: null, scheduledAt: null, status: 'UPCOMING',
        customerId: uuid('7'), customerName: 'Sam', customerPhone: '0400111222', notes: null }],
      people: [{ profileId: uuid('2'), name: 'Dave', role: 'tradie', licenceStatus: 'expiring', licenceExpiresAt: '2026-12-20T00:00:00Z' }],
    })
    expect(schedule.people?.[0]?.licenceStatus).toBe('expiring')
    expect(() => scheduleResponseSchema.parse({
      from: '2026-12-01', to: '2026-12-07', days: [], unassigned: [],
      people: [{ profileId: uuid('2'), name: 'Dave', role: 'tradie', licenceStatus: 'unknown', licenceExpiresAt: null }],
    })).toThrow()

    expect(reviewsSummarySchema.parse({
      averageRating: 4.5, count: 2, needsReplyCount: 0, distribution: [1, 1, 0, 0, 0],
      byProfile: [{ profileId: uuid('2'), name: 'Dave', count: 2 }],
    }).distribution).toEqual([1, 1, 0, 0, 0])
    expect(() => reviewsSummarySchema.parse({ averageRating: null, count: 0, needsReplyCount: 0, distribution: [0, 0, 0] })).toThrow()

    expect(cursorPageSchema(customerJobSchema).parse({
      items: [
        { jobId: uuid('3'), title: 'Tap', status: 'INVOICED', scheduledAt: null, completedAt: '2026-12-01T00:00:00Z',
          invoice: { number: 'INV-1', status: 'SENT', totalCents: 11000, owedCents: 11000 } },
        { jobId: uuid('4'), title: 'Hot water', status: 'UPCOMING', scheduledAt: null, completedAt: null, invoice: null },
        // Managers: Business sends the invoice without amounts.
        { jobId: uuid('5'), title: 'Gutter', status: 'COMPLETED', scheduledAt: null, completedAt: null,
          invoice: { number: 'INV-2', status: 'PAID', totalCents: null, owedCents: null } },
      ],
      nextCursor: null,
    }).items).toHaveLength(3)

    expect(overviewSchema.shape.recentPayments.parse([
      { invoiceId: uuid('6'), amountCents: 1, paidAt: '2026-12-01T00:00:00Z', customerName: null, invoiceNumber: 'INV-1', method: 'bank_transfer' },
    ])[0]?.method).toBe('bank_transfer')
    expect(() => overviewSchema.shape.recentPayments.parse([
      { invoiceId: uuid('6'), amountCents: 1, paidAt: '2026-12-01T00:00:00Z', customerName: null, method: 'cheque' },
    ])).toThrow()
  })
})
