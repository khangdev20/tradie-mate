import React, { createContext, useContext, useMemo } from 'react'
import { StyleSheet, useColorScheme } from 'react-native'
import { palettes, type ColorScheme, type Palette } from './palette'
import { radius, size, space, type } from './tokens'

export interface Theme {
  scheme: ColorScheme
  colors: Palette
  type: typeof type
  radius: typeof radius
  space: typeof space
  size: typeof size
}

function buildTheme(scheme: ColorScheme): Theme {
  return { scheme, colors: palettes[scheme], type, radius, space, size }
}

export const lightTheme = buildTheme('light')
export const darkTheme = buildTheme('dark')

// Default is light so components render without a provider (tests, previews).
const ThemeContext = createContext<Theme>(lightTheme)

export type SchemePreference = ColorScheme | 'system'

interface ThemeProviderProps {
  /** 'system' follows the OS setting. Defaults to 'system'. */
  scheme?: SchemePreference
  children: React.ReactNode
}

export function ThemeProvider({ scheme = 'system', children }: ThemeProviderProps) {
  const system = useColorScheme()
  const resolved: ColorScheme =
    scheme === 'system' ? (system === 'dark' ? 'dark' : 'light') : scheme
  const theme = resolved === 'dark' ? darkTheme : lightTheme
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>
}

export function useTheme(): Theme {
  return useContext(ThemeContext)
}

/**
 * Build a themed StyleSheet hook once per module:
 *   const useStyles = makeStyles((t) => ({ root: { backgroundColor: t.colors.bg } }))
 */
export function makeStyles<T extends StyleSheet.NamedStyles<T>>(factory: (theme: Theme) => T) {
  const cache = new Map<ColorScheme, T>()
  return function useStyles(): T {
    const theme = useTheme()
    return useMemo(() => {
      const hit = cache.get(theme.scheme)
      if (hit) return hit
      const created = StyleSheet.create(factory(theme))
      cache.set(theme.scheme, created)
      return created
    }, [theme])
  }
}
