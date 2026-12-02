import React from 'react'
import { BottomTabBar, DEFAULT_TABS, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('BottomTabBar (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('is a tablist of tabs with selected state', () => {
    renderWithTheme(<BottomTabBar items={DEFAULT_TABS} activeKey="today" onSelect={() => {}} />, scheme)
    expect(screen.UNSAFE_getByProps({ accessibilityRole: 'tablist' })).toBeTruthy()
    expect(screen.getAllByRole('tab')).toHaveLength(4)
    expect(screen.getByRole('tab', { name: 'Today', selected: true })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Jobs', selected: false })).toBeTruthy()
  })

  it('selects via onSelect and speaks the badge count', () => {
    const onSelect = jest.fn()
    renderWithTheme(
      <BottomTabBar
        items={DEFAULT_TABS.map((t) => (t.key === 'invoices' ? { ...t, badgeCount: 2 } : t))}
        activeKey="today"
        onSelect={onSelect}
      />,
      scheme,
    )
    fireEvent.press(screen.getByRole('tab', { name: 'Invoices, 2 new' }))
    expect(onSelect).toHaveBeenCalledWith('invoices')
  })

  it('tabs are at least 60 tall on the canvas with a hairline top', () => {
    renderWithTheme(<BottomTabBar items={DEFAULT_TABS} activeKey="today" onSelect={() => {}} />, scheme)
    const tab = screen.getByRole('tab', { name: 'Today' })
    expect(flat(tab.props.style).minHeight).toBe(60)
    const root = screen.UNSAFE_root.find((n) => flat(n.props.style).borderTopWidth === 1)
    expect(flat(root.props.style).backgroundColor).toBe(p.bg)
  })
})