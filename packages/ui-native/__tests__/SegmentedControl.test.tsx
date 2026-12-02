import React from 'react'
import { SegmentedControl, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

const OPTIONS = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
]

describe.each(SCHEMES)('SegmentedControl (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('is a labelled tablist with selected state per segment', () => {
    renderWithTheme(<SegmentedControl accessibilityLabel="Earnings period" options={OPTIONS} value="week" onChange={() => {}} />, scheme)
    expect(screen.UNSAFE_getByProps({ accessibilityRole: 'tablist', accessibilityLabel: 'Earnings period' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Week', selected: true })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Month', selected: false })).toBeTruthy()
  })

  it('reports changes and keeps 44px segments', () => {
    const onChange = jest.fn()
    renderWithTheme(<SegmentedControl accessibilityLabel="Period" options={OPTIONS} value="week" onChange={onChange} />, scheme)
    const month = screen.getByRole('tab', { name: 'Month' })
    expect(flat(month.props.style).minHeight).toBe(44)
    fireEvent.press(month)
    expect(onChange).toHaveBeenCalledWith('month')
  })

  it('selected segment uses the scheme surface', () => {
    renderWithTheme(<SegmentedControl accessibilityLabel="Period" options={OPTIONS} value="week" onChange={() => {}} />, scheme)
    const week = screen.getByRole('tab', { name: 'Week' })
    expect(flat(week.props.style).backgroundColor).toBe(p.segmentSelected)
  })
})