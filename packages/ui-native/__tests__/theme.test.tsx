import React from 'react'
import { AppText, ThemeProvider, makeStyles, lightTheme, darkTheme, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat } from './helpers'
import { render, screen } from '@testing-library/react-native'

describe('ThemeProvider', () => {
  it('defaults to light without a provider (tests, previews)', () => {
    render(<AppText testID="t">Hello</AppText>)
    expect(flat(screen.getByTestId('t').props.style).color).toBe(lightPalette.text)
  })

  it('can be forced to dark', () => {
    renderWithTheme(<AppText testID="t">Hello</AppText>, 'dark')
    expect(flat(screen.getByTestId('t').props.style).color).toBe(darkPalette.text)
  })

  it('exposes prebuilt themes with the right palettes', () => {
    expect(lightTheme.colors).toBe(lightPalette)
    expect(darkTheme.colors).toBe(darkPalette)
    expect(lightTheme.scheme).toBe('light')
    expect(darkTheme.scheme).toBe('dark')
  })
})

describe('makeStyles', () => {
  it('caches one StyleSheet per scheme', () => {
    let captured: unknown
    const useStyles = makeStyles((t) => ({ root: { backgroundColor: t.colors.bg } }))
    function Probe() {
      captured = useStyles()
      return null
    }
    const { rerender } = render(
      <ThemeProvider scheme="light">
        <Probe />
      </ThemeProvider>,
    )
    const first = captured
    rerender(
      <ThemeProvider scheme="light">
        <Probe />
      </ThemeProvider>,
    )
    expect(captured).toBe(first)
    rerender(
      <ThemeProvider scheme="dark">
        <Probe />
      </ThemeProvider>,
    )
    expect(captured).not.toBe(first)
  })
})