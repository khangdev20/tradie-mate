import React from 'react'
import { StatStrip } from '../src'
import { renderWithTheme, SCHEMES } from './helpers'
import { screen } from '@testing-library/react-native'

const ITEMS = [
  { value: '3', label: 'Jobs' },
  { value: '2', label: 'To invoice' },
  { value: '$1,240', label: 'Expected' },
]

describe.each(SCHEMES)('StatStrip (%s)', (scheme) => {
  it('each column is one accessible element reading label: value', () => {
    renderWithTheme(<StatStrip items={ITEMS} />, scheme)
    expect(screen.getByLabelText('Jobs: 3')).toBeTruthy()
    expect(screen.getByLabelText('To invoice: 2')).toBeTruthy()
    expect(screen.getByLabelText('Expected: $1,240')).toBeTruthy()
  })

  it('renders both orders', () => {
    const { unmount } = renderWithTheme(<StatStrip items={ITEMS} order="labelFirst" />, scheme)
    expect(screen.getByText('Jobs')).toBeTruthy()
    expect(screen.getByText('3')).toBeTruthy()
    unmount()
    renderWithTheme(<StatStrip items={ITEMS} order="valueFirst" />, scheme)
    expect(screen.getByText('3')).toBeTruthy()
  })
})