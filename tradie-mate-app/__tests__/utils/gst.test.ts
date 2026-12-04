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
