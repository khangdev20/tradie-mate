import React from 'react'
import { Pill, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { screen } from '@testing-library/react-native'

describe.each(SCHEMES)('Pill (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('shows the label on a surface-coloured pill', () => {
    renderWithTheme(<Pill label="18 min · 7.4 km" />, scheme)
    expect(screen.getByText('18 min · 7.4 km')).toBeTruthy()
  })

  it('uses the surface token and pill radius', () => {
    const { UNSAFE_root } = renderWithTheme(<Pill label="x" />, scheme)
    const styles = UNSAFE_root.findAll((n) => !!n.props.style).map((n) => flat(n.props.style))
    const pill = styles.find((s) => s.borderRadius === 999)
    expect(pill?.backgroundColor).toBe(p.surface)
  })
})