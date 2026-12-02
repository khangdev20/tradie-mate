import React from 'react'
import { Animated } from 'react-native'
import { Switch, SwitchRow, ThemeProvider, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, mockReduceMotion, SCHEMES } from './helpers'
import { fireEvent, screen, act } from '@testing-library/react-native'

describe.each(SCHEMES)('Switch (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('has switch role, checked state and toggles', () => {
    const onValueChange = jest.fn()
    renderWithTheme(<Switch accessibilityLabel="Take card payments" value={false} onValueChange={onValueChange} />, scheme)
    const node = screen.getByRole('switch', { name: 'Take card payments', checked: false })
    fireEvent.press(node)
    expect(onValueChange).toHaveBeenCalledWith(true)
  })

  it('paints on = accent, off = track', () => {
    const { unmount } = renderWithTheme(<Switch accessibilityLabel="x" value onValueChange={() => {}} testID="s" />, scheme)
    expect(flat(screen.getByTestId('s').props.style).backgroundColor).toBe(p.accent)
    unmount()
    renderWithTheme(<Switch accessibilityLabel="x" value={false} onValueChange={() => {}} testID="s" />, scheme)
    expect(flat(screen.getByTestId('s').props.style).backgroundColor).toBe(p.track)
  })

  it('reports disabled and blocks toggling', () => {
    const onValueChange = jest.fn()
    renderWithTheme(<Switch accessibilityLabel="x" value={false} disabled onValueChange={onValueChange} />, scheme)
    fireEvent.press(screen.getByRole('switch', { name: 'x', disabled: true }))
    expect(onValueChange).not.toHaveBeenCalled()
  })
})

describe('Switch reduced motion', () => {
  it('snaps the knob without Animated.timing when Reduce Motion is on', async () => {
    mockReduceMotion(true)
    const timing = jest.spyOn(Animated, 'timing')
    const setValue = jest.spyOn(Animated.Value.prototype, 'setValue')
    const { rerender } = renderWithTheme(<Switch accessibilityLabel="x" value={false} onValueChange={() => {}} />)
    await act(async () => {})
    timing.mockClear()
    setValue.mockClear()
    rerender(
      <ThemeProvider scheme="light">
        <Switch accessibilityLabel="x" value onValueChange={() => {}} />
      </ThemeProvider>,
    )
    expect(timing).not.toHaveBeenCalled()
    expect(setValue).toHaveBeenCalledWith(1)
  })

  it('animates with Animated.timing when Reduce Motion is off', async () => {
    mockReduceMotion(false)
    const timing = jest.spyOn(Animated, 'timing')
    renderWithTheme(<Switch accessibilityLabel="x" value={false} onValueChange={() => {}} />)
    await act(async () => {})
    expect(timing).toHaveBeenCalled()
  })
})

describe.each(SCHEMES)('SwitchRow (%s)', (scheme) => {
  it('the whole row toggles and reads title + subtitle', () => {
    const onValueChange = jest.fn()
    renderWithTheme(
      <SwitchRow title="Add GST to invoices" subtitle="Turn off if not registered for GST" value={false} onValueChange={onValueChange} />,
      scheme,
    )
    const row = screen.getByRole('switch', {
      name: 'Add GST to invoices, Turn off if not registered for GST',
      checked: false,
    })
    fireEvent.press(row)
    expect(onValueChange).toHaveBeenCalledWith(true)
  })
})