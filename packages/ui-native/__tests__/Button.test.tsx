import React from 'react'
import { ActivityIndicator } from 'react-native'
import { Button, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('Button (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('primary uses the accent background in both schemes', () => {
    renderWithTheme(<Button label="Collect payment" testID="b" />, scheme)
    expect(flat(screen.getByTestId('b').props.style).backgroundColor).toBe(p.accent)
  })

  it('secondary uses fillButton', () => {
    renderWithTheme(<Button label="Get signature" variant="secondary" testID="b" />, scheme)
    expect(flat(screen.getByTestId('b').props.style).backgroundColor).toBe(p.fillButton)
  })

  it('has button role, spoken label and fires onPress', () => {
    const onPress = jest.fn()
    renderWithTheme(<Button label="Collect payment" onPress={onPress} />, scheme)
    fireEvent.press(screen.getByRole('button', { name: 'Collect payment' }))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('supports link role for navigation actions', () => {
    renderWithTheme(<Button label="Create quote" variant="text" role="link" />, scheme)
    expect(screen.getByRole('link', { name: 'Create quote' })).toBeTruthy()
  })

  it('reports busy and disabled states and blocks presses', () => {
    const onPress = jest.fn()
    renderWithTheme(<Button label="Loading" loading onPress={onPress} />, scheme)
    const busy = screen.getByRole('button', { name: 'Loading', busy: true })
    expect(busy.props.accessibilityState).toEqual({ disabled: true, busy: true })
    fireEvent.press(busy)
    expect(onPress).not.toHaveBeenCalled()
    expect(screen.UNSAFE_root.findAllByType(ActivityIndicator)).toHaveLength(1)
    expect(screen.queryByText('Loading')).toBeNull()
  })

  it('keeps the label spoken while disabled', () => {
    renderWithTheme(<Button label="Disabled" disabled />, scheme)
    expect(screen.getByRole('button', { name: 'Disabled', disabled: true })).toBeTruthy()
  })

  it('sizes lg/md/sm to 56/52/44 minimum height', () => {
    const cases = [
      ['lg', 56],
      ['md', 52],
      ['sm', 44],
    ] as const
    for (const [size, height] of cases) {
      const { getByTestId, unmount } = renderWithTheme(<Button label="x" size={size} testID="b" />, scheme)
      expect(flat(getByTestId('b').props.style).minHeight).toBe(height)
      unmount()
    }
  })
})