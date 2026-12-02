import React from 'react'
import { Fab, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('Fab (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('is a labelled 56px round button using the fab tokens', () => {
    const onPress = jest.fn()
    renderWithTheme(<Fab accessibilityLabel="New job" onPress={onPress} testID="fab" />, scheme)
    const style = flat(screen.getByTestId('fab').props.style)
    expect(style.width).toBe(56)
    expect(style.height).toBe(56)
    expect(style.borderRadius).toBe(28)
    expect(style.backgroundColor).toBe(p.fabBg)
    fireEvent.press(screen.getByRole('button', { name: 'New job' }))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('keeps the one allowed shadow in dark only', () => {
    const { getByTestId, unmount } = renderWithTheme(<Fab accessibilityLabel="New job" testID="fab" />, scheme)
    const style = flat(getByTestId('fab').props.style)
    if (scheme === 'dark') {
      expect(style.shadowOpacity).toBe(0.12)
      expect(style.elevation).toBe(6)
    } else {
      expect(style.shadowOpacity).toBeUndefined()
      expect(style.elevation).toBeUndefined()
    }
    unmount()
  })

  it('can be placed inline (floating=false)', () => {
    renderWithTheme(<Fab accessibilityLabel="New job" floating={false} testID="fab" />, scheme)
    expect(flat(screen.getByTestId('fab').props.style).position).not.toBe('absolute')
  })
})