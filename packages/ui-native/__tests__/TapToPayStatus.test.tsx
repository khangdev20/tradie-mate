import React from 'react'
import { Animated } from 'react-native'
import { TapToPayStatus, ThemeProvider, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, mockReduceMotion, SCHEMES } from './helpers'
import { screen, act } from '@testing-library/react-native'

describe.each(SCHEMES)('TapToPayStatus (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('ready state is a polite summary reading headline and message', () => {
    renderWithTheme(
      <TapToPayStatus state="ready" headline="Ready for payment" message="Hold a card, phone or watch near the top of this phone." />,
      scheme,
    )
    const node = screen.getByRole('summary', {
      name: 'Ready for payment. Hold a card, phone or watch near the top of this phone.',
    })
    expect(node.props.accessibilityLiveRegion).toBe('polite')
  })

  it('failed state is an alert; done uses the accent circle', () => {
    const { unmount } = renderWithTheme(<TapToPayStatus state="failed" headline="Card declined" />, scheme)
    expect(screen.getByRole('alert', { name: 'Card declined' })).toBeTruthy()
    unmount()
    renderWithTheme(<TapToPayStatus state="done" headline="Payment received" />, scheme)
    const circle = screen.UNSAFE_root.find((n) => flat(n.props.style).width === 112)
    expect(flat(circle.props.style).backgroundColor).toBe(p.accent)
  })
})

describe('TapToPayStatus reduced motion', () => {
  it('does not start the pulse loop when Reduce Motion is on', async () => {
    mockReduceMotion(true)
    const loop = jest.spyOn(Animated, 'loop')
    const { rerender } = renderWithTheme(<TapToPayStatus state="ready" headline="Ready for payment" />)
    await act(async () => {})
    loop.mockClear()
    rerender(
      <ThemeProvider scheme="light">
        <TapToPayStatus state="reading" headline="Reading card…" />
      </ThemeProvider>,
    )
    await act(async () => {})
    expect(loop).not.toHaveBeenCalled()
  })

  it('pulses while reading when Reduce Motion is off', async () => {
    mockReduceMotion(false)
    const loop = jest.spyOn(Animated, 'loop')
    const { rerender } = renderWithTheme(<TapToPayStatus state="ready" headline="Ready for payment" />)
    await act(async () => {})
    loop.mockClear()
    rerender(
      <ThemeProvider scheme="light">
        <TapToPayStatus state="reading" headline="Reading card…" />
      </ThemeProvider>,
    )
    await act(async () => {})
    expect(loop).toHaveBeenCalled()
  })
})