import React from 'react'
import { Chip, ChipGroup, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('Chip (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('standalone chip is a button with selected state and 44px height', () => {
    const onPress = jest.fn()
    renderWithTheme(<Chip label="Materials" selected onPress={onPress} />, scheme)
    const node = screen.getByRole('button', { name: 'Materials', selected: true })
    expect(flat(node.props.style).minHeight).toBe(44)
    expect(flat(node.props.style).backgroundColor).toBe(p.inverse)
    fireEvent.press(node)
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('unselected chip uses the fill background', () => {
    renderWithTheme(<Chip label="Fuel" />, scheme)
    expect(flat(screen.getByRole('button', { name: 'Fuel' }).props.style).backgroundColor).toBe(p.fill)
  })
})

describe.each(SCHEMES)('ChipGroup (%s)', (scheme) => {
  const OPTIONS = [
    { value: 'materials', label: 'Materials' },
    { value: 'fuel', label: 'Fuel' },
  ]

  it('is a radiogroup of radio chips with checked state', () => {
    const onChange = jest.fn()
    renderWithTheme(<ChipGroup accessibilityLabel="Category" options={OPTIONS} value="materials" onChange={onChange} />, scheme)
    expect(screen.UNSAFE_getByProps({ accessibilityRole: 'radiogroup', accessibilityLabel: 'Category' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Materials', checked: true })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Fuel', checked: false })).toBeTruthy()
    fireEvent.press(screen.getByRole('radio', { name: 'Fuel' }))
    expect(onChange).toHaveBeenCalledWith('fuel')
  })
})