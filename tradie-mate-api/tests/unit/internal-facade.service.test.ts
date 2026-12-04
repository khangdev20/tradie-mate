import { describe, expect, it, vi } from 'vitest'
import {
  assignJobBodySchema,
  cursorQuerySchema,
  listInvoicesQuerySchema,
  listReviewsQuerySchema,
  panelContextResponseSchema,
  replyToReviewBodySchema,
  reportsQuerySchema,
  scheduleQuerySchema,
  updateCustomerNotesBodySchema,
} from '@tradiemate/contracts'

vi.mock('../../src/config/db', () => ({ db: {} }))
vi.mock('../../src/services/sms.service', () => ({ sendTransactionalSms: vi.fn() }))

import {
  blockingDocuments,
  dayInTimezone,
  deriveQuoteState,
  paginate,
  resolveReportWindow,
  weeklyBuckets,
} from '../../src/services/internal-facade.service'

const ID = '00000000-0000-4000-8000-000000000001'

describe('facade query/body schemas', () => {
  it('defaults cursor pagination to 25 and caps at 100', () => {
    expect(cursorQuerySchema.parse({}).limit).toBe(25)
    expect(cursorQuerySchema.parse({ limit: '100' }).limit).toBe(100)
    expect(cursorQuerySchema.safeParse({ limit: '101' }).success).toBe(false)
    expect(cursorQuerySchema.safeParse({ cursor: 'not-a-uuid' }).success).toBe(false)
  })

  it('validates invoice status filter', () => {
    expect(listInvoicesQuerySchema.parse({ status: 'PAID' }).status).toBe('PAID')
    expect(listInvoicesQuerySchema.safeParse({ status: 'paid' }).success).toBe(false)
  })

  it('parses reviews needsReply flag', () => {
    expect(listReviewsQuerySchema.parse({ needsReply: 'true' }).needsReply).toBe(true)
    expect(listReviewsQuerySchema.parse({ needsReply: 'false' }).needsReply).toBe(false)
    expect(listReviewsQuerySchema.parse({}).needsReply).toBeUndefined()
  })

  it('reports default to month and reject unknown periods', () => {
    expect(reportsQuerySchema.parse({}).period).toBe('month')
    expect(reportsQuerySchema.safeParse({ period: 'decade' }).success).toBe(false)
    expect(reportsQuerySchema.safeParse({ period: 'week', from: '2026-12-01' }).success).toBe(true)
    expect(reportsQuerySchema.safeParse({ from: '01/12/2026' }).success).toBe(false)
  })

  it('requires from/to for schedule', () => {
    expect(scheduleQuerySchema.safeParse({ from: '2026-12-01' }).success).toBe(false)
    expect(scheduleQuerySchema.safeParse({ from: '2026-12-01', to: '2026-12-07' }).success).toBe(true)
  })

  it('validates write bodies', () => {
    expect(updateCustomerNotesBodySchema.safeParse({ notes: '' }).success).toBe(true)
    expect(updateCustomerNotesBodySchema.safeParse({ notes: 'x'.repeat(5001) }).success).toBe(false)
    expect(assignJobBodySchema.safeParse({ profileId: ID, day: '2026-12-03' }).success).toBe(true)
    expect(assignJobBodySchema.safeParse({ profileId: 'x', day: '2026-12-03' }).success).toBe(false)
    expect(replyToReviewBodySchema.safeParse({ reply: '   ' }).success).toBe(false)
    expect(replyToReviewBodySchema.parse({ reply: ' Thanks! ' }).reply).toBe('Thanks!')
  })

  it('panel-context response schema accepts profiles + nullable orgName', () => {
    const parsed = panelContextResponseSchema.parse({
      profiles: [{ id: ID, orgId: ID, orgName: 'Dave Plumbing', role: 'owner', displayName: 'Dave' }],
      orgName: null,
    })
    expect(parsed.profiles).toHaveLength(1)
  })
})

describe('pure facade helpers', () => {
  it('paginate returns nextCursor only when more rows exist', () => {
    const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    expect(paginate(rows, 2)).toEqual({ items: [{ id: 'a' }, { id: 'b' }], nextCursor: 'b' })
    expect(paginate(rows, 3)).toEqual({ items: rows, nextCursor: null })
    expect(paginate([], 25)).toEqual({ items: [], nextCursor: null })
  })

  it('derives quote board state from status and opens', () => {
    expect(deriveQuoteState('sent', 0)).toBe('notOpened')
    expect(deriveQuoteState('sent', 2)).toBe('opened')
    expect(deriveQuoteState('accepted', 0)).toBe('accepted')
    expect(deriveQuoteState('declined', 1)).toBe('declined')
    expect(deriveQuoteState('expired', 0)).toBe('expired')
    expect(deriveQuoteState('draft', 0)).toBeNull()
  })

  it('formats a day in the org timezone', () => {
    // 23:30 UTC on 1 Dec is already 2 Dec in Brisbane (UTC+10).
    expect(dayInTimezone(new Date('2026-12-01T23:30:00Z'), 'Australia/Brisbane')).toBe('2026-12-02')
    expect(dayInTimezone(new Date('2026-12-01T23:30:00Z'), 'UTC')).toBe('2026-12-01')
  })

  describe('calendar report periods to date in the org timezone (ADR-0042 D4)', () => {
    const tz = 'Australia/Brisbane'

    it('week runs from Monday and includes today', () => {
      // Saturday 5 Dec 2026, 10:00 Brisbane.
      expect(resolveReportWindow('week', undefined, new Date('2026-12-05T00:00:00Z'), tz)).toEqual({ fromDay: '2026-11-30', days: 6 })
      // 00:30 Monday 7 Dec in Brisbane is still Sunday 6 Dec in UTC.
      expect(resolveReportWindow('week', undefined, new Date('2026-12-06T14:30:00Z'), tz)).toEqual({ fromDay: '2026-12-07', days: 1 })
    })

    it('month rolls over at local midnight, not UTC midnight', () => {
      // 23:59 on 30 Nov in Brisbane.
      expect(resolveReportWindow('month', undefined, new Date('2026-11-30T13:59:00Z'), tz)).toEqual({ fromDay: '2026-11-01', days: 30 })
      // 00:00 on 1 Dec in Brisbane, still 30 Nov in UTC.
      expect(resolveReportWindow('month', undefined, new Date('2026-11-30T14:00:00Z'), tz)).toEqual({ fromDay: '2026-12-01', days: 1 })
      // Sydney is on daylight time (UTC+11) in December.
      expect(resolveReportWindow('month', undefined, new Date('2026-11-30T13:00:00Z'), 'Australia/Sydney')).toEqual({ fromDay: '2026-12-01', days: 1 })
    })

    it('quarter covers the whole calendar quarter on its last day', () => {
      // 12:00 on 30 Sep in Brisbane.
      expect(resolveReportWindow('quarter', undefined, new Date('2026-09-30T02:00:00Z'), tz)).toEqual({ fromDay: '2026-07-01', days: 92 })
      // 23:00 on 31 Dec in Brisbane.
      expect(resolveReportWindow('quarter', undefined, new Date('2026-12-31T13:00:00Z'), tz)).toEqual({ fromDay: '2026-10-01', days: 92 })
      expect(resolveReportWindow('quarter', undefined, new Date('2026-02-14T00:00:00Z'), tz)).toEqual({ fromDay: '2026-01-01', days: 45 })
    })

    it('year is the Australian financial year from 1 July (30 June / 1 July boundary)', () => {
      // 23:59 on 30 Jun 2026 in Brisbane: last day of FY 2025-26.
      expect(resolveReportWindow('year', undefined, new Date('2026-06-30T13:59:00Z'), tz)).toEqual({ fromDay: '2025-07-01', days: 365 })
      // 00:30 on 1 Jul 2026 in Brisbane, still 30 Jun in UTC: first day of FY 2026-27.
      expect(resolveReportWindow('year', undefined, new Date('2026-06-30T14:30:00Z'), tz)).toEqual({ fromDay: '2026-07-01', days: 1 })
      expect(resolveReportWindow('quarter', undefined, new Date('2026-06-30T14:30:00Z'), tz)).toEqual({ fromDay: '2026-07-01', days: 1 })
      // January to June belongs to the year that started the previous July.
      expect(resolveReportWindow('year', undefined, new Date('2027-02-10T00:00:00Z'), tz).fromDay).toBe('2026-07-01')
    })

    it('an explicit from keeps its fixed-length window', () => {
      const now = new Date('2026-12-10T02:00:00Z')
      expect(resolveReportWindow('month', '2026-11-01', now, 'UTC')).toEqual({ fromDay: '2026-11-01', days: 30 })
      expect(resolveReportWindow('year', '2026-01-01', now, 'UTC').days).toBe(365)
    })
  })

  it('buckets revenue into 7-day weeks in integer cents', () => {
    const start = new Date('2026-11-01T00:00:00Z')
    const buckets = weeklyBuckets(
      [
        { paidAt: new Date('2026-11-01T01:00:00Z'), revenueCents: 1000 },
        { paidAt: new Date('2026-11-07T23:00:00Z'), revenueCents: 250 },
        { paidAt: new Date('2026-11-08T00:00:00Z'), revenueCents: 500 },
        { paidAt: new Date('2026-12-30T00:00:00Z'), revenueCents: 9999 }, // outside window
        { paidAt: new Date('2026-10-31T00:00:00Z'), revenueCents: 7 }, // before window
      ],
      start,
      30,
    )
    expect(buckets).toHaveLength(5)
    expect(buckets.slice(0, 2)).toEqual([1250, 500])
    expect(buckets.every(Number.isInteger)).toBe(true)
  })

  it('blocks assignment on expired licence/insurance only', () => {
    const dayEnd = new Date('2026-12-05T00:00:00Z')
    const past = new Date('2026-11-01T00:00:00Z')
    const future = new Date('2027-06-01T00:00:00Z')
    expect(blockingDocuments([{ docType: 'TRADE_LICENCE', status: 'EXPIRED', expiresAt: past }], dayEnd)).toEqual(['TRADE_LICENCE'])
    expect(blockingDocuments([{ docType: 'PUBLIC_LIABILITY_INSURANCE', status: 'VERIFIED', expiresAt: past }], dayEnd))
      .toEqual(['PUBLIC_LIABILITY_INSURANCE'])
    expect(blockingDocuments([{ docType: 'TRADE_LICENCE', status: 'VERIFIED', expiresAt: future }], dayEnd)).toEqual([])
    expect(blockingDocuments([{ docType: 'WHITE_CARD', status: 'EXPIRED', expiresAt: past }], dayEnd)).toEqual([])
    expect(blockingDocuments([{ docType: 'TRADE_LICENCE', status: 'PENDING', expiresAt: past }], dayEnd)).toEqual([])
    expect(blockingDocuments([], dayEnd)).toEqual([])
  })
})
