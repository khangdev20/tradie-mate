import React from 'react'
import { TextField, PhoneField, SearchField, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('TextField (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('links the visible label to the input', () => {
    renderWithTheme(<TextField label="Email" placeholder="you@business.com.au" />, scheme)
    expect(screen.getByLabelText('Email')).toBeTruthy()
    expect(screen.getByText('Email', { includeHiddenElements: true })).toBeTruthy()
  })

  it('shows a 1.5px accent focus border', () => {
    renderWithTheme(<TextField label="Email" />, scheme)
    const input = screen.getByLabelText('Email')
    const field = screen.UNSAFE_root.find((n) => flat(n.props.style).borderWidth === 1.5)
    expect(flat(field.props.style).borderColor).toBe('transparent')
    fireEvent(input, 'focus')
    const focused = screen.UNSAFE_root.find((n) => flat(n.props.style).borderWidth === 1.5)
    expect(flat(focused.props.style).borderColor).toBe(p.accentText)
  })

  it('error uses a polite live region and is spoken as the hint', () => {
    renderWithTheme(<TextField label="Email" error="Enter a valid email address" />, scheme)
    expect(screen.getByText('Enter a valid email address')).toBeTruthy()
    expect(screen.getByLabelText('Email').props.accessibilityHint).toBe('Enter a valid email address')
    const live = screen.UNSAFE_root.find((n) => n.props.accessibilityLiveRegion === 'polite')
    expect(live).toBeTruthy()
  })

  it('hint is shown when there is no error', () => {
    renderWithTheme(<TextField label="Mobile" hint="We will text you a 6 digit code." />, scheme)
    expect(screen.getByText('We will text you a 6 digit code.')).toBeTruthy()
  })
})

describe.each(SCHEMES)('PhoneField (%s)', (scheme) => {
  it('defaults to +61 with a labelled country picker and phone keypad', () => {
    const onCountryPress = jest.fn()
    renderWithTheme(<PhoneField label="Mobile number" onCountryPress={onCountryPress} />, scheme)
    fireEvent.press(screen.getByRole('button', { name: 'Country code +61' }))
    expect(onCountryPress).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText('Mobile number').props.keyboardType).toBe('phone-pad')
  })

  it('accepts another country code', () => {
    renderWithTheme(<PhoneField label="Mobile" countryCode="+64" />, scheme)
    expect(screen.getByRole('button', { name: 'Country code +64' })).toBeTruthy()
  })
})

describe.each(SCHEMES)('SearchField (%s)', (scheme) => {
  it('requires a spoken label and uses the search keypad return key', () => {
    renderWithTheme(<SearchField accessibilityLabel="Search customers" placeholder="Search name or suburb" />, scheme)
    const input = screen.getByLabelText('Search customers')
    expect(input.props.returnKeyType).toBe('search')
  })
})