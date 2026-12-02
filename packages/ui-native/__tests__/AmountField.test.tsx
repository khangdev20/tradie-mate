import React from 'react'
import { AmountField } from '../src'
import { renderWithTheme, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('AmountField (%s)', (scheme) => {
  it('speaks the label with dollars and uses the decimal keypad', () => {
    renderWithTheme(<AmountField value="286.00" onChangeText={() => {}} accessibilityLabel="Quote amount" />, scheme)
    const input = screen.getByLabelText('Quote amount, dollars')
    expect(input.props.keyboardType).toBe('decimal-pad')
    expect(input.props.maxFontSizeMultiplier).toBe(1.3)
  })

  it('strips everything but digits and dots before reporting', () => {
    const onChangeText = jest.fn()
    renderWithTheme(<AmountField value="" onChangeText={onChangeText} accessibilityLabel="Cash received" />, scheme)
    fireEvent.changeText(screen.getByLabelText('Cash received, dollars'), '$2a8b6.0x0')
    expect(onChangeText).toHaveBeenCalledWith('286.00')
  })

  it('shows the caption and placeholder', () => {
    renderWithTheme(
      <AmountField value="" onChangeText={() => {}} accessibilityLabel="Quote amount" caption="Includes GST $26.00" />,
      scheme,
    )
    expect(screen.getByText('Includes GST $26.00')).toBeTruthy()
    expect(screen.getByLabelText('Quote amount, dollars').props.placeholder).toBe('0.00')
  })
})