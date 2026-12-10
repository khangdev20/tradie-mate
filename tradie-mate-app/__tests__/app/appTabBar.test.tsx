// ADR-0049 — the tab bar lives on the four tab roots only.
import React from 'react'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import { renderTabBar } from '../../src/app/navigation/AppTabBar'

jest.mock('@react-navigation/native', () => jest.requireActual('@react-navigation/native'))

const TABS = ['Today', 'Jobs', 'Invoices', 'Profile']

function setup(index: number, screens: string[] = [], defaultPrevented = false) {
  const routes = TABS.map((name, i) => ({
    key: `${name}-key`,
    name,
    state: i === index && screens.length ? { index: screens.length - 1, routes: screens.map((s) => ({ key: s, name: s })) } : undefined,
  }))
  const navigation = { navigate: jest.fn(), emit: jest.fn(() => ({ defaultPrevented })) }
  let r!: ReactTestRenderer.ReactTestRenderer
  act(() => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme="light">{renderTabBar({ state: { index, routes }, navigation } as any)}</ThemeProvider>,
    )
  })
  const tab = (name: string) =>
    r.root.findAll((n) => n.props.accessibilityRole === 'tab' && n.props.accessibilityLabel === name && typeof n.props.onPress === 'function')[0]
  return { r, navigation, tab }
}

describe('app tab bar', () => {
  it.each([
    [0, []],
    [0, ['Dashboard']],
    [1, ['JobList']],
    [2, ['InvoiceList']],
    [3, ['ProfileMain']],
  ])('shows on the root of tab %s %j', (index, screens) => {
    expect(setup(index, screens).tab('Today')).toBeDefined()
  })

  it.each([
    [0, ['Dashboard', 'Notifications']],
    [1, ['JobList', 'JobDetail']],
    [2, ['InvoiceList', 'InvoiceDetail']],
    [3, ['ProfileMain', 'Settings']],
  ])('hides on a sub screen of tab %s %j', (index, screens) => {
    const { tab } = setup(index, screens)
    for (const name of TABS) expect(tab(name)).toBeUndefined()
  })

  it('tells the tab it was pressed, so a stack can return to its root', () => {
    const { navigation, tab } = setup(1, ['JobList'])
    act(() => tab('Jobs').props.onPress())
    expect(navigation.emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'Jobs-key', canPreventDefault: true })
    expect(navigation.navigate).not.toHaveBeenCalled()
  })

  it('switches to another tab unless the press was handled', () => {
    const open = setup(0)
    act(() => open.tab('Jobs').props.onPress())
    expect(open.navigation.navigate).toHaveBeenCalledWith('Jobs', undefined)

    const held = setup(0, [], true)
    act(() => held.tab('Jobs').props.onPress())
    expect(held.navigation.navigate).not.toHaveBeenCalled()
  })
})
