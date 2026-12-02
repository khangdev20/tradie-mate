import React from 'react'
import { BarChart, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { screen } from '@testing-library/react-native'

const VALUES = [180, 420, 260, 560, 340, 0, 120]
const LABELS = ['T', 'W', 'T', 'F', 'S', 'S', 'M']

describe.each(SCHEMES)('BarChart (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('is an image whose label summarises the data', () => {
    renderWithTheme(
      <BarChart values={VALUES} labels={LABELS} accessibilityLabel="Earnings by day this week. Highest Friday, $560." />,
      scheme,
    )
    expect(screen.getByRole('image', { name: 'Earnings by day this week. Highest Friday, $560.' })).toBeTruthy()
    expect(screen.getByText('F', { includeHiddenElements: true })).toBeTruthy()
  })

  it('draws one bar per value; the current period uses the active colour', () => {
    renderWithTheme(<BarChart values={VALUES} labels={LABELS} accessibilityLabel="Chart" />, scheme)
    const bars = screen.UNSAFE_root.findAll((n) => {
      if (typeof n.type !== 'string') return false
      const s = flat(n.props.style)
      return (s.borderRadius === 8 || s.borderRadius === 1) && typeof s.height === 'number'
    })
    expect(bars).toHaveLength(7)
    expect(flat(bars[6].props.style).backgroundColor).toBe(p.chartBarActive)
    expect(flat(bars[0].props.style).backgroundColor).toBe(p.chartBar)
  })

  it('zero values render as a 2px stub in the empty colour; highlightIndex overrides', () => {
    renderWithTheme(<BarChart values={VALUES} labels={LABELS} highlightIndex={3} accessibilityLabel="Chart" />, scheme)
    const bars = screen.UNSAFE_root.findAll((n) => {
      if (typeof n.type !== 'string') return false
      const s = flat(n.props.style)
      return (s.borderRadius === 8 || s.borderRadius === 1) && typeof s.height === 'number'
    })
    expect(flat(bars[5].props.style).height).toBe(2)
    expect(flat(bars[5].props.style).backgroundColor).toBe(p.chartBarEmpty)
    expect(flat(bars[3].props.style).backgroundColor).toBe(p.chartBarActive)
  })
})