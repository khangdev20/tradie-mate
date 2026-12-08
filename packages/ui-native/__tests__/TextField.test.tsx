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

  const fieldBorder = () =>
    flat(screen.UNSAFE_root.find((n) => flat(n.props.style).borderWidth === 1.5).props.style).borderColor

  it('status="default" keeps a transparent border', () => {
    renderWithTheme(<TextField label="ABN" status="default" hint="Enter 11 digits" />, scheme)
    expect(fieldBorder()).toBe('transparent')
  })

  it('status="success" tints the border with positiveDot (paired with hint text)', () => {
    renderWithTheme(<TextField label="ABN" status="success" hint="ABN verified" />, scheme)
    expect(fieldBorder()).toBe(p.positiveDot)
    expect(screen.getByText('ABN verified')).toBeTruthy()
  })

  it('status="warning" tints the border with warnDot (paired with hint text)', () => {
    renderWithTheme(<TextField label="ABN" status="warning" hint="Keep entering digits" />, scheme)
    expect(fieldBorder()).toBe(p.warnDot)
    expect(screen.getByText('Keep entering digits')).toBeTruthy()
  })

  it('status="error" tints the border with dangerText (paired with error text)', () => {
    renderWithTheme(<TextField label="ABN" status="error" error="That ABN does not look right" />, scheme)
    expect(fieldBorder()).toBe(p.dangerText)
    expect(screen.getByText('That ABN does not look right')).toBeTruthy()
  })

  it('the error string border wins over a success status', () => {
    renderWithTheme(<TextField label="ABN" status="success" error="Server rejected it" />, scheme)
    expect(fieldBorder()).toBe(p.dangerText)
  })

  it('focus ring overrides a status tint so focus stays visible', () => {
    renderWithTheme(<TextField label="ABN" status="success" hint="ABN verified" />, scheme)
    fireEvent(screen.getByLabelText('ABN'), 'focus')
    expect(fieldBorder()).toBe(p.accentText)
  })

  it('warns in dev when a non-default status has no paired hint or error', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    renderWithTheme(<TextField label="ABN" status="warning" />, scheme)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('status="warning"'))
    warn.mockRestore()
  })

  it('does not warn when status is default or when text is supplied', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    renderWithTheme(<TextField label="A" status="default" />, scheme)
    renderWithTheme(<TextField label="B" status="success" hint="ok" />, scheme)
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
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