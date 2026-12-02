import React from 'react'
import { ListRow, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('ListRow (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('is one accessible element with a combined spoken label', () => {
    const onPress = jest.fn()
    renderWithTheme(
      <ListRow title="Sarah Nguyen" subtitle="INV-0045 · Hot water swap" value="$560.00" onPress={onPress} />,
      scheme,
    )
    fireEvent.press(screen.getByRole('button', { name: 'Sarah Nguyen, INV-0045 · Hot water swap, $560.00' }))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('is not a button without onPress', () => {
    renderWithTheme(<ListRow title="Xero" value="Connected" />, scheme)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('Connected')).toBeTruthy()
  })

  it('md/lg rows are at least 60/72 tall with a hairline divider', () => {
    const cases = [
      ['md', 60],
      ['lg', 72],
    ] as const
    for (const [size, height] of cases) {
      const { getByTestId, unmount } = renderWithTheme(<ListRow title="x" size={size} testID="r" />, scheme)
      const style = flat(getByTestId('r').props.style)
      expect(style.minHeight).toBe(height)
      expect(style.borderBottomWidth).toBe(1)
      expect(style.borderBottomColor).toBe(p.hairline)
      unmount()
    }
  })

  it('divider=false drops the hairline and valueCaption renders', () => {
    renderWithTheme(<ListRow title="Bunnings" value="$128.50" valueCaption="GST $11.68" divider={false} testID="r" />, scheme)
    expect(flat(screen.getByTestId('r').props.style).borderBottomWidth).toBeUndefined()
    expect(screen.getByText('GST $11.68')).toBeTruthy()
  })
})