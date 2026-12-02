import React from 'react'
import { AppText, lightPalette, darkPalette, type Palette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'

const paletteFor = (scheme: string): Palette => (scheme === 'dark' ? darkPalette : lightPalette)

describe.each(SCHEMES)('AppText (%s)', (scheme) => {
  const p = paletteFor(scheme)

  it('colours each tone from the active palette', () => {
    const tones = [
      ['default', p.text],
      ['muted', p.textMuted],
      ['subtle', p.textSubtle],
      ['accent', p.accentText],
      ['warning', p.warnText],
      ['danger', p.dangerText],
      ['onAccent', p.onAccent],
      ['onInverse', p.onInverse],
      ['ctaTint', p.ctaTintText],
    ] as const
    for (const [tone, color] of tones) {
      const { getByTestId, unmount } = renderWithTheme(
        <AppText testID="t" tone={tone}>
          Hello
        </AppText>,
        scheme,
      )
      expect(flat(getByTestId('t').props.style).color).toBe(color)
      unmount()
    }
  })

  it('applies the type scale and caps large variants at 1.3 font scaling', () => {
    const { getByTestId } = renderWithTheme(
      <AppText testID="t" variant="display">
        $1,880
      </AppText>,
      scheme,
    )
    const node = getByTestId('t')
    expect(flat(node.props.style).fontSize).toBe(48)
    expect(node.props.maxFontSizeMultiplier).toBe(1.3)
  })

  it('leaves body text uncapped and tabular by default', () => {
    const { getByTestId } = renderWithTheme(<AppText testID="t">Body</AppText>, scheme)
    const node = getByTestId('t')
    expect(node.props.maxFontSizeMultiplier).toBeUndefined()
    expect(flat(node.props.style).fontVariant).toEqual(['tabular-nums'])
  })

  it('honours weight, align and tabular=false', () => {
    const { getByTestId } = renderWithTheme(
      <AppText testID="t" weight="600" align="center" tabular={false}>
        Hi
      </AppText>,
      scheme,
    )
    const style = flat(getByTestId('t').props.style)
    expect(style.fontWeight).toBe('600')
    expect(style.textAlign).toBe('center')
    expect(style.fontVariant).toBeUndefined()
  })
})