import { lightPalette, darkPalette } from '../src'
import { checkPalette, EXEMPTIONS } from '../scripts/contrast.js'

describe.each([
  ['light', lightPalette],
  ['dark', darkPalette],
])('%s palette contrast (WCAG AA)', (scheme, palette) => {
  it('text pairs >= 4.5:1 and meaning-carrying non-text pairs >= 3:1', () => {
    const { failures } = checkPalette(palette, scheme)
    expect(failures).toEqual([])
  })
})

describe('contrast exemptions', () => {
  it('are documented with reasons (never silent)', () => {
    expect(EXEMPTIONS.length).toBeGreaterThan(0)
    for (const e of EXEMPTIONS) {
      expect(e.reason.length).toBeGreaterThan(10)
    }
  })
})