// ADR-0049 — the sign-in header from the board, on the same single screen.
import React from 'react'
import { Keyboard, StatusBar } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import { LoginScreen } from '../../../src/screens/auth/LoginScreen'

jest.mock('../../../src/services/apiService', () => ({ ApiError: class ApiError extends Error {} }))
jest.mock('../../../src/services/authPreferences', () => ({
  AuthPreferences: { getSignInTab: () => 'mobile', setSignInTab: jest.fn() },
}))
jest.mock('../../../src/store/auth.store', () => ({
  useAuthStore: () => ({ clearError: mockClearError, isLoading: false, needsReauth: false, error: null }),
}))
const mockClearError = () => {}

const keyboard: Record<string, () => void> = {}
const listeners: Record<string, () => void> = {}
const navigation = {
  navigate: jest.fn(),
  addListener: jest.fn((event: string, callback: () => void) => {
    listeners[event] = callback
    return () => {}
  }),
}

let r: ReactTestRenderer.ReactTestRenderer
let barStyle: jest.SpyInstance

beforeEach(async () => {
  jest.spyOn(Keyboard, 'addListener').mockImplementation((event: any, callback: any) => {
    keyboard[event.replace('Will', 'Did')] = callback
    return { remove: () => {} } as any
  })
  barStyle = jest.spyOn(StatusBar, 'setBarStyle').mockImplementation(() => {})
  await act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme="light"><LoginScreen navigation={navigation} route={{}} /></ThemeProvider>,
    )
  })
})

afterEach(async () => {
  await act(async () => r.unmount())
  jest.restoreAllMocks()
})

const headline = () =>
  r.root.findAll((n) => String(n.type) === 'Text' && n.props.accessibilityRole === 'header' && n.props.children === 'auth.tagline')
const receipt = () => r.root.findAll((n) => String(n.type) === 'View' && n.props.testID === 'sign-in-receipt')

describe('sign-in header', () => {
  it('shows the headline as the screen heading, with the receipt as decoration', () => {
    expect(headline()).toHaveLength(1)
    expect(receipt()).toHaveLength(1)
    expect(receipt()[0].props.accessibilityElementsHidden).toBe(true)
    expect(receipt()[0].props.importantForAccessibility).toBe('no-hide-descendants')
  })

  it('gets out of the way while the keyboard is open', async () => {
    await act(async () => keyboard.keyboardDidShow())
    expect(headline()).toHaveLength(0)
    expect(receipt()).toHaveLength(0)
    await act(async () => keyboard.keyboardDidHide())
    expect(headline()).toHaveLength(1)
  })

  it('uses a light status bar only while this screen is in front', () => {
    expect(barStyle).toHaveBeenLastCalledWith('light-content')
    act(() => listeners.blur())
    expect(barStyle).toHaveBeenLastCalledWith('dark-content')
    act(() => listeners.focus())
    expect(barStyle).toHaveBeenLastCalledWith('light-content')
  })

  it('gives the main button the board’s arrow', () => {
    const [button] = r.root.findAll((n) => n.props.label === 'auth.textMeCode')
    expect(button.props.trailingIcon).toBe('arrowRight')
  })
})
