import React from 'react'
import { Animated, LayoutAnimation } from 'react-native'
import { ExpandableOption, AppText } from '../src'
import { renderWithTheme, mockReduceMotion, SCHEMES } from './helpers'
import { fireEvent, screen, act } from '@testing-library/react-native'

describe.each(SCHEMES)('ExpandableOption (%s)', (scheme) => {
  it('exposes expanded state and only shows the panel when expanded', () => {
    const { unmount } = renderWithTheme(
      <ExpandableOption icon="cash" title="Cash" subtitle="Record cash you've been handed" expanded={false} onToggle={() => {}}>
        <AppText>Panel body</AppText>
      </ExpandableOption>,
      scheme,
    )
    const row = screen.getByRole('button', { name: "Cash, Record cash you've been handed", expanded: false })
    expect(row).toBeTruthy()
    expect(screen.queryByText('Panel body')).toBeNull()
    unmount()
    renderWithTheme(
      <ExpandableOption icon="cash" title="Cash" expanded onToggle={() => {}}>
        <AppText>Panel body</AppText>
      </ExpandableOption>,
      scheme,
    )
    expect(screen.getByRole('button', { name: 'Cash', expanded: true })).toBeTruthy()
    expect(screen.getByText('Panel body')).toBeTruthy()
  })

  it('fires onToggle from the header', () => {
    const onToggle = jest.fn()
    renderWithTheme(
      <ExpandableOption icon="qr" title="Show QR code" expanded={false} onToggle={onToggle}>
        <AppText>Panel</AppText>
      </ExpandableOption>,
      scheme,
    )
    fireEvent.press(screen.getByRole('button', { name: 'Show QR code' }))
    expect(onToggle).toHaveBeenCalledTimes(1)
  })
})

describe('ExpandableOption reduced motion', () => {
  it('skips LayoutAnimation and Animated.timing when Reduce Motion is on', async () => {
    mockReduceMotion(true)
    const layout = jest.spyOn(LayoutAnimation, 'configureNext')
    const timing = jest.spyOn(Animated, 'timing')
    const onToggle = jest.fn()
    renderWithTheme(
      <ExpandableOption icon="cash" title="Cash" expanded={false} onToggle={onToggle}>
        <AppText>Panel</AppText>
      </ExpandableOption>,
    )
    await act(async () => {})
    layout.mockClear()
    timing.mockClear()
    fireEvent.press(screen.getByRole('button', { name: 'Cash' }))
    expect(onToggle).toHaveBeenCalledTimes(1)
    expect(layout).not.toHaveBeenCalled()
    expect(timing).not.toHaveBeenCalled()
  })

  it('uses LayoutAnimation when Reduce Motion is off', async () => {
    mockReduceMotion(false)
    const layout = jest.spyOn(LayoutAnimation, 'configureNext')
    renderWithTheme(
      <ExpandableOption icon="cash" title="Cash" expanded={false} onToggle={() => {}}>
        <AppText>Panel</AppText>
      </ExpandableOption>,
    )
    await act(async () => {})
    fireEvent.press(screen.getByRole('button', { name: 'Cash' }))
    expect(layout).toHaveBeenCalled()
  })
})