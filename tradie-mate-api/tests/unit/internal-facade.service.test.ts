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

  it('resolves rolling report windows', () => {
    const now = new Date('2026-12-10T02:00:00Z')
    expect(resolveReportWindow('week', undefined, now, 'Australia/Brisbane')).toEqual({ fromDay: '2026-12-04', days: 7 })
    expect(resolveReportWindow('month', '2026-11-01', now, 'UTC')).toEqual({ fromDay: '2026-11-01', days: 30 })
    expect(resolveReportWindow('year', undefined, now, 'UTC').days).toBe(365)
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
