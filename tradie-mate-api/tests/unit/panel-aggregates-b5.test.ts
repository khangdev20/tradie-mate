import { describe, expect, it } from 'vitest'
import { quotesSummarySchema, reportsSummarySchema } from '@tradiemate/contracts'

/** ADR-0042 step B5 "Aggregates": contract compatibility. */

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`
const reports = {
  period: 'month', revenueCents: 0, jobsCount: 0, averageJobCents: 0, repeatRate: null,
  weeklyRevenueCents: [], basGstCollectedCents: 0, basGstOnExpensesCents: 0, exclusions: [],
}
const quotes = { winRate: null, waitingCents: 0, averageReplyHours: null, exclusions: [] }

describe('B5 contracts', () => {
  it('older Core payloads without byProfile or won still parse', () => {
    expect(reportsSummarySchema.parse(reports).byProfile).toBeUndefined()
    expect(quotesSummarySchema.parse(quotes).won).toBeUndefined()
  })

  it('byProfile has a null person for work with nobody assigned', () => {
    const parsed = reportsSummarySchema.parse({
      ...reports,
      byProfile: [
        { profileId: uuid('1'), name: 'Tina Tradie', revenueCents: 30000 },
        { profileId: null, name: null, revenueCents: 5000 },
      ],
    })
    expect(parsed.byProfile?.[1]).toEqual({ profileId: null, name: null, revenueCents: 5000 })
    expect(() => reportsSummarySchema.parse({ ...reports, byProfile: [{ profileId: 'x', name: null, revenueCents: 1 }] })).toThrow()
  })

  it('won lists at most five quotes', () => {
    const item = { quoteId: uuid('2'), customerName: 'Sam Lee', jobTitle: null, totalCents: 100000 }
    const won = quotesSummarySchema.parse({ ...quotes, won: { count: 1, totalCents: 100000, items: [item] } }).won
    expect(won?.items[0]?.jobTitle).toBeNull()
    expect(() => quotesSummarySchema.parse({
      ...quotes, won: { count: 6, totalCents: 600000, items: Array.from({ length: 6 }, () => item) },
    })).toThrow()
  })
})
