import React from 'react'
import { DayPicker, WEEK_DAYS, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('DayPicker (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('each day is a checkbox reading its full name with checked state', () => {
    renderWithTheme(<DayPicker value={[true, false, true, true, true, true, false]} onChange={() => {}} />, scheme)
    expect(screen.getByRole('checkbox', { name: 'Monday', checked: true })).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: 'Tuesday', checked: false })).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: 'Sunday', checked: false })).toBeTruthy()
    expect(screen.getAllByRole('checkbox')).toHaveLength(7)
  })

  it('toggles the pressed day only and keeps 44px targets', () => {
    const onChange = jest.fn()
    const value = [true, false, true, true, true, true, false]
    renderWithTheme(<DayPicker value={value} onChange={onChange} />, scheme)
    const tuesday = screen.getByRole('checkbox', { name: 'Tuesday' })
    expect(flat(tuesday.props.style).height).toBe(44)
    fireEvent.press(tuesday)
    expect(onChange).toHaveBeenCalledWith([true, true, true, true, true, true, false])
  })

  it('on days use the inverse background', () => {
    renderWithTheme(<DayPicker value={[true, false, false, false, false, false, false]} onChange={() => {}} />, scheme)
    expect(flat(screen.getByRole('checkbox', { name: 'Monday' }).props.style).backgroundColor).toBe(p.inverse)
  })

  it('exposes the Monday-first week', () => {
    expect(WEEK_DAYS.map((d) => d.long)).toEqual([
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ])
  })
})