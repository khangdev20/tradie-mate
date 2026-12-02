import React from 'react'
import { OtpInput, NumberPad } from '../src'
import { renderWithTheme, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('OtpInput (%s)', (scheme) => {
  it('announces progress politely', () => {
    renderWithTheme(<OtpInput value="48" />, scheme)
    const node = screen.getByLabelText('Code, 2 of 6 digits entered')
    expect(node.props.accessibilityLiveRegion).toBe('polite')
    expect(node.props.accessibilityRole).toBe('text')
  })

  it('honours a custom length and shows the error assertively', () => {
    renderWithTheme(<OtpInput value="123" length={4} error="That code didn't match" />, scheme)
    expect(screen.getByLabelText('Code, 3 of 4 digits entered')).toBeTruthy()
    const error = screen.getByText("That code didn't match")
    expect(error.props.accessibilityLiveRegion).toBe('assertive')
  })
})

describe.each(SCHEMES)('NumberPad (%s)', (scheme) => {
  it('keys are keyboardkey role; digits and delete report correctly', () => {
    const onDigit = jest.fn()
    const onDelete = jest.fn()
    renderWithTheme(<NumberPad onDigit={onDigit} onDelete={onDelete} />, scheme)
    expect(screen.getAllByRole('keyboardkey')).toHaveLength(11)
    fireEvent.press(screen.getByRole('keyboardkey', { name: '7' }))
    expect(onDigit).toHaveBeenCalledWith('7')
    fireEvent.press(screen.getByRole('keyboardkey', { name: 'Delete' }))
    expect(onDelete).toHaveBeenCalledTimes(1)
  })

  it('empty extra key is hidden from screen readers; extraKey shows it', () => {
    const { unmount } = renderWithTheme(<NumberPad onDigit={() => {}} onDelete={() => {}} />, scheme)
    const hidden = screen.UNSAFE_root.findAll((n) => n.props.accessibilityElementsHidden === true)
    expect(hidden.length).toBeGreaterThan(0)
    unmount()
    const onDigit = jest.fn()
    renderWithTheme(<NumberPad onDigit={onDigit} onDelete={() => {}} extraKey="." />, scheme)
    fireEvent.press(screen.getByRole('keyboardkey', { name: '.' }))
    expect(onDigit).toHaveBeenCalledWith('.')
  })
})