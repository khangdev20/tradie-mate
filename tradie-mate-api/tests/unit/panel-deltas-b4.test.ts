import { describe, expect, it, vi } from 'vitest'
import { overviewSchema, quotesSummarySchema, reportsSummarySchema } from '@tradiemate/contracts'

vi.mock('../../src/config/db', () => ({ db: {} }))
vi.mock('../../src/services/sms.service', () => ({ sendTransactionalSms: vi.fn() }))

import { previousWindow } from '../../src/services/internal-facade.service'

/** ADR-0042 step B4 "Period deltas": the comparison window and contract compatibility. */

describe('previousWindow: the previous calendar period cut to the same elapsed days', () => {
  it('month: 1 to 5 December compares with 1 to 5 November', () => {
    expect(previousWindow('month', { fromDay: '2026-12-01', days: 5 })).toEqual({ fromDay: '2026-11-01', days: 5 })
  })

  it('month rollover: a longer month is cut at the end of the shorter previous month', () => {
    expect(previousWindow('month', { fromDay: '2026-03-01', days: 31 })).toEqual({ fromDay: '2026-02-01', days: 28 })
    expect(previousWindow('month', { fromDay: '2026-01-01', days: 31 })).toEqual({ fromDay: '2025-12-01', days: 31 })
  })

  it('week: the previous Monday-to-date', () => {
    expect(previousWindow('week', { fromDay: '2026-11-30', days: 6 })).toEqual({ fromDay: '2026-11-23', days: 6 })
  })

  it('quarter: the previous quarter, cut on the last day of a quarter', () => {
    expect(previousWindow('quarter', { fromDay: '2026-10-01', days: 66 })).toEqual({ fromDay: '2026-07-01', days: 66 })
    expect(previousWindow('quarter', { fromDay: '2026-07-01', days: 92 })).toEqual({ fromDay: '2026-04-01', days: 91 })
    expect(previousWindow('quarter', { fromDay: '2026-01-01', days: 90 })).toEqual({ fromDay: '2025-10-01', days: 90 })
  })

  it('year: the previous financial year from 1 July (30 June / 1 July boundary)', () => {
    expect(previousWindow('year', { fromDay: '2026-07-01', days: 1 })).toEqual({ fromDay: '2025-07-01', days: 1 })
    expect(previousWindow('year', { fromDay: '2025-07-01', days: 365 })).toEqual({ fromDay: '2024-07-01', days: 365 })
    // FY 2027-28 has 29 February; the previous year has 365 days.
    expect(previousWindow('year', { fromDay: '2027-07-01', days: 366 })).toEqual({ fromDay: '2026-07-01', days: 365 })
  })

  it('an explicit from compares with the same number of days just before it', () => {
    expect(previousWindow('month', { fromDay: '2026-11-01', days: 30 }, true)).toEqual({ fromDay: '2026-10-02', days: 30 })
  })
})

describe('B4 contracts', () => {
  const money = { owedCents: 0, overdueCents: 0, paidThisMonthCents: 0, gstCents: 0, nextPayoutCents: null, nextPayoutAt: null, keepForBasCents: 0 }
  const reports = {
    period: 'month', revenueCents: 0, jobsCount: 0, averageJobCents: 0, repeatRate: null,
    weeklyRevenueCents: [], basGstCollectedCents: 0, basGstOnExpensesCents: 0, exclusions: [],
  }
  const quotes = { winRate: null, waitingCents: 0, averageReplyHours: null, exclusions: [] }

  it('older Core payloads without the new fields still parse', () => {
    expect(overviewSchema.shape.money.parse(money)).toBeTruthy()
    expect(reportsSummarySchema.parse(reports)).toBeTruthy()
    expect(quotesSummarySchema.parse(quotes)).toBeTruthy()
  })

  it('new fields parse; previous may be null when there was no data', () => {
    expect(overviewSchema.shape.money.parse({ ...money, paidPreviousMonthToDateCents: null }).paidPreviousMonthToDateCents).toBeNull()
    expect(overviewSchema.shape.money.parse({ ...money, paidPreviousMonthToDateCents: 22000 }).paidPreviousMonthToDateCents).toBe(22000)
    expect(reportsSummarySchema.parse({
      ...reports,
      previous: { from: '2026-11-01', to: '2026-11-05', revenueCents: 20000, jobsCount: 1, averageJobCents: 20000, repeatRate: null },
    }).previous?.from).toBe('2026-11-01')
    expect(reportsSummarySchema.parse({ ...reports, previous: null }).previous).toBeNull()
    const q = quotesSummarySchema.parse({
      ...quotes, periodFrom: '2026-12-01', periodTo: '2026-12-05', waitingCount: 1, averageWonCents: null,
      previous: { winRate: 0.5, averageReplyHours: 5, averageWonCents: 50000 },
    })
    expect(q.previous?.averageWonCents).toBe(50000)
    expect(quotesSummarySchema.parse({ ...quotes, previous: null }).previous).toBeNull()
  })
})
