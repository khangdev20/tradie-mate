import React from 'react'
import { IconButton, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('IconButton (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('is a labelled 44x44 button', () => {
    const onPress = jest.fn()
    renderWithTheme(
      <IconButton icon="search" accessibilityLabel="Search jobs" onPress={onPress} testID="ib" />,
      scheme,
    )
    const node = screen.getByRole('button', { name: 'Search jobs' })
    const style = flat(screen.getByTestId('ib').props.style)
    expect(style.width).toBe(44)
    expect(style.height).toBe(44)
    fireEvent.press(node)
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('soft appearance paints a fill circle', () => {
    renderWithTheme(<IconButton icon="phone" appearance="soft" accessibilityLabel="Call Sarah" testID="ib" />, scheme)
    const style = flat(screen.getByTestId('ib').props.style)
    expect(style.backgroundColor).toBe(p.fill)
    expect(style.borderRadius).toBe(22)
  })

  it('reports disabled state and blocks presses', () => {
    const onPress = jest.fn()
    renderWithTheme(<IconButton icon="search" accessibilityLabel="Search" disabled onPress={onPress} />, scheme)
    fireEvent.press(screen.getByRole('button', { name: 'Search', disabled: true }))
    expect(onPress).not.toHaveBeenCalled()
  })
})