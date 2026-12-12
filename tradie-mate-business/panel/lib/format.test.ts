import { describe, expect, it } from 'vitest'
import { formatAUD, formatAUDCompact, formatDate, formatDateTime, relativeTime } from './format'

describe('formatAUD', () => {
  it('converts integer cents to AUD', () => {
    expect(formatAUD(30800)).toBe('$308.00')
    expect(formatAUD(1168)).toBe('$11.68')
  })
  it('handles zero and nullish', () => {
    expect(formatAUD(0)).toBe('$0.00')
    expect(formatAUD(undefined as unknown as number)).toBe('$0.00')
  })
  it('compact drops decimals when whole', () => {
    expect(formatAUDCompact(30800)).toBe('$308')
    expect(formatAUDCompact(30850)).toBe('$308.50')
  })
})

describe('dates in business timezone', () => {
  it('formats a UTC instant in Australia/Brisbane', () => {
    // 2026-12-04T00:05:00Z is 10:05 am same day in Brisbane (UTC+10).
    expect(formatDate('2026-12-04T00:05:00Z')).toContain('4 Dec 2026')
    expect(formatDateTime('2026-12-04T00:05:00Z')).toContain('10:05')
  })
  it('returns a dash for missing/invalid', () => {
    expect(formatDate(null)).toBe('—')
    expect(formatDate('not-a-date')).toBe('—')
  })
  it('relative time buckets', () => {
    const now = new Date('2026-12-04T12:00:00Z')
    expect(relativeTime('2026-12-04T11:59:30Z', now)).toBe('just now')
    expect(relativeTime('2026-12-04T09:00:00Z', now)).toBe('3h ago')
    expect(relativeTime('2026-12-01T12:00:00Z', now)).toBe('3d ago')
  })
})