import React from 'react'
import { AccessibilityInfo, StyleSheet, type StyleProp } from 'react-native'
import { render } from '@testing-library/react-native'
import { ThemeProvider, type ColorScheme } from '../src'

export const SCHEMES: ColorScheme[] = ['light', 'dark']

export function renderWithTheme(ui: React.ReactElement, scheme: ColorScheme = 'light') {
  return render(<ThemeProvider scheme={scheme}>{ui}</ThemeProvider>)
}

export function flat(style: StyleProp<unknown>): Record<string, unknown> {
  return (StyleSheet.flatten(style as never) ?? {}) as Record<string, unknown>
}

/** Must be called before render: useReducedMotion reads the flag on mount. */
export function mockReduceMotion(enabled: boolean) {
  return jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(enabled)
}