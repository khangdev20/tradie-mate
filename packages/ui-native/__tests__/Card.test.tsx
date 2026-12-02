import React from 'react'
import { Card, AppText, lightPalette, darkPalette, type Palette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

const paletteFor = (scheme: string): Palette => (scheme === 'dark' ? darkPalette : lightPalette)

describe.each(SCHEMES)('Card (%s)', (scheme) => {
  const p = paletteFor(scheme)

  it('is flat with radius 16 and the tone background', () => {
    const tones = [
      ['fill', p.fill],
      ['soft', p.fillSoft],
      ['surface', p.surface],
      ['ctaTint', p.ctaTint],
    ] as const
    for (const [tone, color] of tones) {
      const { getByTestId, unmount } = renderWithTheme(
        <Card tone={tone} testID="c">
          <AppText>Body</AppText>
        </Card>,
        scheme,
      )
      const style = flat(getByTestId('c').props.style)
      expect(style.backgroundColor).toBe(color)
      expect(style.borderRadius).toBe(16)
      expect(style.shadowOpacity).toBeUndefined()
      unmount()
    }
  })

  it('is pressable only when onPress is set, with label and hint', () => {
    const onPress = jest.fn()
    const { unmount } = renderWithTheme(
      <Card onPress={onPress} accessibilityLabel="Next job" accessibilityHint="Opens the job">
        <AppText>Body</AppText>
      </Card>,
      scheme,
    )
    fireEvent.press(screen.getByRole('button', { name: 'Next job' }))
    expect(onPress).toHaveBeenCalledTimes(1)
    unmount()
    renderWithTheme(
      <Card>
        <AppText>Body</AppText>
      </Card>,
      scheme,
    )
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('applies the padding scale', () => {
    const cases = [
      ['sm', 12],
      ['md', 20],
      ['lg', 24],
    ] as const
    for (const [padding, vertical] of cases) {
      const { getByTestId, unmount } = renderWithTheme(
        <Card padding={padding} testID="c">
          <AppText>x</AppText>
        </Card>,
        scheme,
      )
      const style = flat(getByTestId('c').props.style)
      expect(style.paddingVertical ?? style.padding).toBe(vertical)
      unmount()
    }
  })
})