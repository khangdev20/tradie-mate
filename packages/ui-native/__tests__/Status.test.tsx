import React from 'react'
import { StatusDot, StatusText, lightPalette, darkPalette, type Palette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { screen } from '@testing-library/react-native'

const paletteFor = (scheme: string): Palette => (scheme === 'dark' ? darkPalette : lightPalette)

describe.each(SCHEMES)('StatusDot (%s)', (scheme) => {
  const p = paletteFor(scheme)

  it('paints each tone from the palette and stays decorative', () => {
    const tones = [
      ['positive', p.positiveDot],
      ['warning', p.warnDot],
      ['danger', p.dangerDot],
      ['neutral', p.neutralDot],
    ] as const
    for (const [tone, color] of tones) {
      const { UNSAFE_root, unmount } = renderWithTheme(<StatusDot tone={tone} />, scheme)
      const dot = UNSAFE_root.find((n) => flat(n.props.style).width === 7)
      expect(flat(dot.props.style).backgroundColor).toBe(color)
      expect(dot.props.accessible).toBe(false)
      unmount()
    }
  })

  it('hollow renders a ring, not a fill', () => {
    const { UNSAFE_root } = renderWithTheme(<StatusDot hollow />, scheme)
    const dot = UNSAFE_root.find((n) => flat(n.props.style).width === 7)
    const style = flat(dot.props.style)
    expect(style.backgroundColor).toBe('transparent')
    expect(style.borderWidth).toBe(1.5)
  })
})

describe.each(SCHEMES)('StatusText (%s)', (scheme) => {
  const p = paletteFor(scheme)

  it('always renders the label text next to the dot (colour is never alone)', () => {
    renderWithTheme(<StatusText label="Expired" tone="danger" />, scheme)
    expect(screen.getByText('Expired')).toBeTruthy()
    expect(screen.UNSAFE_root.find((n) => flat(n.props.style).width === 7)).toBeTruthy()
  })

  it('strong emphasis colours the text with the *Text token, never the dot token', () => {
    const cases = [
      ['positive', p.accentText],
      ['warning', p.warnText],
      ['danger', p.dangerText],
    ] as const
    for (const [tone, color] of cases) {
      const { getByText, unmount } = renderWithTheme(<StatusText label="Status" tone={tone} />, scheme)
      expect(flat(getByText('Status').props.style).color).toBe(color)
      unmount()
    }
  })

  it('neutral and quiet read as muted text', () => {
    const { getByText } = renderWithTheme(<StatusText label="To do" tone="neutral" />, scheme)
    expect(flat(getByText('To do').props.style).color).toBe(p.textMuted)
  })
})