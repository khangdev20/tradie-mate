import React from 'react'
import Svg, { Circle } from 'react-native-svg'
import { SelectableRow, CheckCircle, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('SelectableRow (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('is a checkbox with combined label and checked state', () => {
    const onToggle = jest.fn()
    renderWithTheme(
      <SelectableRow title="Sarah Kowalski" subtitle="Paddington · 4 jobs" selected onToggle={onToggle} />,
      scheme,
    )
    const row = screen.getByRole('checkbox', { name: 'Sarah Kowalski, Paddington · 4 jobs', checked: true })
    fireEvent.press(row)
    expect(onToggle).toHaveBeenCalledTimes(1)
  })

  it('row is at least 68 tall; avatar can be hidden', () => {
    renderWithTheme(<SelectableRow title="Mark Dunn" selected={false} onToggle={() => {}} avatar={false} testID="r" />, scheme)
    expect(flat(screen.getByTestId('r').props.style).minHeight).toBe(68)
    expect(screen.queryByText('MD')).toBeNull()
  })

  it('check circle fills with the accent when checked', () => {
    const { UNSAFE_root, unmount } = renderWithTheme(<CheckCircle checked />, scheme)
    const circle = UNSAFE_root.findAllByType(Circle)[0]
    expect(circle.props.fill).toBe(p.accentText)
    unmount()
    const { UNSAFE_root: root2 } = renderWithTheme(<CheckCircle checked={false} />, scheme)
    const ring = root2.findAllByType(Circle)[0]
    expect(ring.props.fill).toBe('none')
    expect(ring.props.stroke).toBe(p.hairlineStrong)
  })
})