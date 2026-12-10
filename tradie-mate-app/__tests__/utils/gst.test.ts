import { calculateGST } from '../../src/utils/gst'

describe('calculateGST (aligned with @tradiemate/domain)', () => {
  it('applies 10% GST when registered', () => {
    expect(calculateGST(10_000, true)).toEqual({ subtotal: 10_000, gst: 1_000, total: 11_000 })
  })

  it('applies zero GST when not registered', () => {
    expect(calculateGST(10_000, false)).toEqual({ subtotal: 10_000, gst: 0, total: 10_000 })
  })

  it('rejects non-integer cents', () => {
    expect(() => calculateGST(10.5)).toThrow(/integer/)
  })
})

describe('expense money helpers', () => {
  const { estimateGstFromTotal, parseAmountToCents } = require('../../src/utils/gst')

  it('estimates GST inside a GST-inclusive total the same way Core does', () => {
    expect(estimateGstFromTotal(4500)).toBe(409)
    expect(estimateGstFromTotal(11000)).toBe(1000)
  })

  it('parses typed amounts to integer cents', () => {
    expect(parseAmountToCents('45')).toBe(4500)
    expect(parseAmountToCents('45.5')).toBe(4550)
    expect(parseAmountToCents('$1,234.56')).toBe(123456)
    expect(parseAmountToCents('0.1')).toBe(10)
  })

  it('rejects text that is not an amount', () => {
    expect(parseAmountToCents('')).toBeNull()
    expect(parseAmountToCents('abc')).toBeNull()
    expect(parseAmountToCents('1.234')).toBeNull()
    expect(parseAmountToCents('-5')).toBeNull()
  })
})
