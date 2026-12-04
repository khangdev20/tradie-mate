import { describe, expect, it, vi } from 'vitest'
import {
  customerDetailSchema,
  customerSummarySchema,
  listCustomersQuerySchema,
  overviewSchema,
  paymentsSummarySchema,
  reportsSummarySchema,
} from '@tradiemate/contracts'

vi.mock('../../src/config/db', () => ({ db: {} }))
vi.mock('../../src/services/sms.service', () => ({ sendTransactionalSms: vi.fn() }))

import { windowLastDay } from '../../src/services/internal-facade.service'

/** ADR-0042 step B2 "Money": pure helpers and contract compatibility. */

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`
const money = { owedCents: 0, overdueCents: 0, paidThisMonthCents: 0, gstCents: 0, nextPayoutCents: null, nextPayoutAt: null }
const reports = {
  period: 'quarter', revenueCents: 0, jobsCount: 0, averageJobCents: 0, repeatRate: null,
  weeklyRevenueCents: [], basGstCollectedCents: 0, basGstOnExpensesCents: 0, exclusions: [],
}
const customer = { id: uuid('1'), name: 'Sam', phone: '0400', suburb: null, source: 'MANUAL', jobsCount: 0, spentCents: 0, lastJobAt: null }

describe('windowLastDay', () => {
  it('is the last day of a window, today for a period to date', () => {
    expect(windowLastDay('2026-11-30', 6)).toBe('2026-12-05')
    expect(windowLastDay('2026-07-01', 92)).toBe('2026-09-30')
    expect(windowLastDay('2025-07-01', 365)).toBe('2026-06-30')
    expect(windowLastDay('2026-12-01', 1)).toBe('2026-12-01')
  })
})

describe('B2 contracts', () => {
  it('older Core payloads without the new fields still parse (newer Panel, older Core)', () => {
    expect(paymentsSummarySchema.parse(money)).toBeTruthy()
    expect(reportsSummarySchema.parse(reports)).toBeTruthy()
    expect(customerSummarySchema.parse(customer)).toBeTruthy()
    expect(customerDetailSchema.parse(customer)).toBeTruthy()
    expect(overviewSchema.shape.money.parse({ ...money, keepForBasCents: 0 })).toBeTruthy()
  })

  it('new fields parse; balances are null for roles that may not see money; bas may be null', () => {
    expect(customerSummarySchema.parse({ ...customer, owedCents: 21000, overdueCents: 11000 }).owedCents).toBe(21000)
    expect(customerSummarySchema.parse({ ...customer, owedCents: null, overdueCents: null }).overdueCents).toBeNull()
    expect(paymentsSummarySchema.parse({ ...money, invoiceCount: 41, owedCount: 7, overdueCount: 2 }).invoiceCount).toBe(41)
    expect(overviewSchema.shape.money.parse({
      ...money, keepForBasCents: 700, expectedNext30Cents: 32000, expectedNext30Count: 3, afterBasCents: 10300,
    }).afterBasCents).toBe(10300)

    const full = reportsSummarySchema.parse({
      ...reports, from: '2026-10-01', to: '2026-12-05', salesInclGstCents: 11000, weeklySalesInclGstCents: [0, 11000],
      bas: { from: '2026-10-01', to: '2026-12-05', salesInclGstCents: 11000, gstCollectedCents: 1000, gstOnExpensesCents: 1300, basGstToPayCents: -300 },
    })
    expect(full.bas?.basGstToPayCents).toBe(-300) // negative means a refund
    expect(reportsSummarySchema.parse({ ...reports, bas: null }).bas).toBeNull()
    expect(() => reportsSummarySchema.parse({ ...reports, from: '5 Dec' })).toThrow()
  })

  it('customers take an optional owing filter', () => {
    expect(listCustomersQuerySchema.parse({})).toEqual({ limit: 25 })
    expect(listCustomersQuerySchema.parse({ owing: 'true' })).toEqual({ limit: 25, owing: true })
    expect(listCustomersQuerySchema.parse({ owing: 'false' })).toEqual({ limit: 25, owing: false })
    expect(() => listCustomersQuerySchema.parse({ owing: 'yes' })).toThrow()
  })
})
