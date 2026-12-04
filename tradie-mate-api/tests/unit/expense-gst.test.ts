import { describe, expect, it } from 'vitest'
import { computeExpenseGstCents } from '../../src/services/expense.service'

describe('computeExpenseGstCents (ADR-0047)', () => {
  it('stores Core GST when claimable and org is GST-registered', () => {
    // 1100 incl GST → 100 GST (1/11)
    expect(computeExpenseGstCents({ amountCents: 1100, gstClaimable: true, gstRegistered: true })).toBe(100)
  })

  it('stores zero when the claimable toggle is off', () => {
    expect(computeExpenseGstCents({ amountCents: 1100, gstClaimable: false, gstRegistered: true })).toBe(0)
  })

  it('stores zero when the org is not GST-registered', () => {
    expect(computeExpenseGstCents({ amountCents: 1100, gstClaimable: true, gstRegistered: false })).toBe(0)
  })

  it('rounds fractional cents the same way as invoice GST', () => {
    // 1001 / 11 = 91.0... → 91
    expect(computeExpenseGstCents({ amountCents: 1001, gstClaimable: true, gstRegistered: true })).toBe(91)
  })
})
