import React from 'react'
import { FieldRow, TextField, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('FieldRow (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('tappable row reads label, value and a check prompt when highlighted', () => {
    const onPress = jest.fn()
    renderWithTheme(
      <FieldRow label="Total, including GST · check this" value="$286.00" large highlight onPress={onPress} />,
      scheme,
    )
    fireEvent.press(screen.getByRole('button', { name: 'Total, including GST · check this, $286.00, please check' }))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('highlight paints the warn tint', () => {
    renderWithTheme(<FieldRow label="Total" value="$286.00" highlight testID="r" />, scheme)
    expect(flat(screen.getByTestId('r').props.style).backgroundColor).toBe(p.warnTint)
  })

  it('placeholder reads muted when there is no value; note renders', () => {
    renderWithTheme(<FieldRow label="GST" placeholder="Add amount" note="Worked out for you" />, scheme)
    expect(screen.getByText('Add amount')).toBeTruthy()
    expect(screen.getByText('Worked out for you')).toBeTruthy()
  })

  it('supports custom children instead of a value', () => {
    renderWithTheme(
      <FieldRow label="Job">
        <TextField accessibilityLabel="Job" value="Blocked drain" onChangeText={() => {}} />
      </FieldRow>,
      scheme,
    )
    expect(screen.getByLabelText('Job')).toBeTruthy()
  })

  it('read-only row is not a button', () => {
    renderWithTheme(<FieldRow label="GST" value="$26.00" />, scheme)
    expect(screen.queryByRole('button')).toBeNull()
  })
})