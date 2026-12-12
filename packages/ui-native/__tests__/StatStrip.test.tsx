import React from 'react'
import { StatStrip } from '../src'
import { renderWithTheme, SCHEMES } from './helpers'
import { screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'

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

  it('leaves room on both sides of each divider so figures never touch the line', () => {
    renderWithTheme(<StatStrip items={ITEMS} />, scheme)
    const style = (label: string) => StyleSheet.flatten(screen.getByLabelText(label).props.style)
    expect(style('Jobs: 3').paddingRight).toBeGreaterThan(0)
    expect(style('To invoice: 2').paddingLeft).toBeGreaterThan(0)
    expect(style('To invoice: 2').paddingRight).toBeGreaterThan(0)
    expect(style('Expected: $1,240').paddingLeft).toBeGreaterThan(0)
    expect(style('Expected: $1,240').paddingRight ?? 0).toBe(0)
  })

  it('sizes columns to their content instead of splitting the width evenly', () => {
    renderWithTheme(<StatStrip items={ITEMS} />, scheme)
    const cell = StyleSheet.flatten(screen.getByLabelText('Jobs: 3').props.style)
    expect(cell.flexBasis).toBeUndefined()
    expect(cell.flex).toBeUndefined()
    expect(cell.flexGrow).toBe(1)
  })

  it('keeps a long figure on one line by shrinking it', () => {
    renderWithTheme(<StatStrip items={ITEMS} />, scheme)
    const value = screen.getByText('$1,240')
    expect(value.props.numberOfLines).toBe(1)
    expect(value.props.adjustsFontSizeToFit).toBe(true)
  })
})
