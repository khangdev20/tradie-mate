import React from 'react'
import { LineItem, AmountSummary, KeyValue, HeroValue, Switch } from '../src'
import { renderWithTheme, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('LineItem (%s)', (scheme) => {
  it('reads name, detail and pre-formatted amount as one element', () => {
    renderWithTheme(<LineItem name="Labour" detail="1.5 hrs × $95.00" amount="$142.50" />, scheme)
    expect(screen.getByLabelText('Labour, 1.5 hrs × $95.00, $142.50')).toBeTruthy()
  })

  it('becomes a button when editable', () => {
    const onPress = jest.fn()
    renderWithTheme(<LineItem name="Labour" amount="$142.50" onPress={onPress} />, scheme)
    fireEvent.press(screen.getByRole('button', { name: 'Labour, , $142.50' }))
    expect(onPress).toHaveBeenCalledTimes(1)
  })
})

describe.each(SCHEMES)('AmountSummary (%s)', (scheme) => {
  it('renders lines and total as strings; GST is just another line (no tax maths)', () => {
    renderWithTheme(
      <AmountSummary
        lines={[
          { label: 'Subtotal', value: '$260.00' },
          { label: 'GST (10%)', value: '$26.00' },
        ]}
        total="$286.00"
        note="Syncs to Xero when paid"
      />,
      scheme,
    )
    expect(screen.getByLabelText('Subtotal, $260.00')).toBeTruthy()
    expect(screen.getByLabelText('GST (10%), $26.00')).toBeTruthy()
    expect(screen.getByLabelText('Total, $286.00')).toBeTruthy()
    expect(screen.getByText('Syncs to Xero when paid')).toBeTruthy()
  })

  it('totalLabel is overridable', () => {
    renderWithTheme(<AmountSummary lines={[]} totalLabel="Amount due" total="$90.00" />, scheme)
    expect(screen.getByLabelText('Amount due, $90.00')).toBeTruthy()
  })
})

describe.each(SCHEMES)('KeyValue (%s)', (scheme) => {
  it('reads label and value together', () => {
    renderWithTheme(<KeyValue label="GST to pay the ATO" value="$3,359" strong />, scheme)
    expect(screen.getByLabelText('GST to pay the ATO, $3,359')).toBeTruthy()
  })
})

describe.each(SCHEMES)('HeroValue (%s)', (scheme) => {
  it('speaks label, value with suffix and delta', () => {
    renderWithTheme(
      <HeroValue label="Earned this week, incl. GST" value="$1,880" delta="+12% on last week" size="display" />,
      scheme,
    )
    expect(screen.getByLabelText('Earned this week, incl. GST, $1,880, +12% on last week')).toBeTruthy()
  })

  it('renders suffix and labelRight controls', () => {
    renderWithTheme(
      <HeroValue label="Next job" value="8:00" suffix="AM" labelRight={<Switch accessibilityLabel="Include GST" value onValueChange={() => {}} />} />,
      scheme,
    )
    expect(screen.getByText('AM', { exact: false })).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'Include GST' })).toBeTruthy()
    expect(screen.getByLabelText('Next job, 8:00 AM')).toBeTruthy()
  })
})