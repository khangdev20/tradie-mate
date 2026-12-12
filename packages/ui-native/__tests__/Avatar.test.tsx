import React from 'react'
import { Avatar, initialsOf, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { screen } from '@testing-library/react-native'

describe('initialsOf', () => {
  it('takes the first two words', () => {
    expect(initialsOf('Sarah Kowalski')).toBe('SK')
    expect(initialsOf('Dave')).toBe('D')
    expect(initialsOf('  mark   dunn ')).toBe('MD')
  })
})

describe.each(SCHEMES)('Avatar (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('shows initials and stays decorative (name is read from the row)', () => {
    renderWithTheme(<Avatar name="Sarah Kowalski" />, scheme)
    expect(screen.getByText('SK', { includeHiddenElements: true })).toBeTruthy()
    const node = screen.UNSAFE_root.find((n) => flat(n.props.style).borderRadius === 22)
    expect(node.props.accessible).toBe(false)
    expect(node.props.importantForAccessibility).toBe('no-hide-descendants')
  })

  it('soft tone uses fillSoft in light and fill in dark', () => {
    renderWithTheme(<Avatar name="Sarah Kowalski" />, scheme)
    const node = screen.UNSAFE_root.find((n) => flat(n.props.style).borderRadius === 22)
    expect(flat(node.props.style).backgroundColor).toBe(scheme === 'dark' ? p.fill : p.fillSoft)
  })

  it('strong tone uses the avatar tokens at 52 and 64', () => {
    for (const size of [52, 64] as const) {
      const { UNSAFE_root, unmount } = renderWithTheme(<Avatar name="Sarah Kowalski" size={size} tone="strong" />, scheme)
      const node = UNSAFE_root.find((n) => flat(n.props.style).borderRadius === size / 2)
      const style = flat(node.props.style)
      expect(style.backgroundColor).toBe(p.avatarStrongBg)
      expect(style.width).toBe(size)
      const label = screen.getByText('SK', { includeHiddenElements: true })
      expect(flat(label.props.style).color).toBe(p.avatarStrongFg)
      unmount()
    }
  })
})