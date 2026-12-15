import { formatNextUp } from '../../src/utils/when'

describe('formatNextUp', () => {
  const now = new Date(2026, 11, 10, 14, 0) // Thu 10 Dec 2026, 2 PM local

  it('shows only the time for a job later today', () => {
    expect(formatNextUp(new Date(2026, 11, 10, 16, 30), now)).toBe('4:30 PM')
  })

  it('names tomorrow', () => {
    expect(formatNextUp(new Date(2026, 11, 11, 9, 0), now)).toBe('Tomorrow 9:00 AM')
  })

  it('names the weekday and date further out', () => {
    expect(formatNextUp(new Date(2026, 11, 18, 9, 0), now)).toBe('Fri 18 Dec 9:00 AM')
  })
})
