import React from 'react'
import Svg from 'react-native-svg'
import { Icon, ICON_NAMES, lightPalette, darkPalette } from '../src'
import { renderWithTheme, SCHEMES } from './helpers'

describe.each(SCHEMES)('Icon (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('is decorative: hidden from screen readers', () => {
    const { UNSAFE_root } = renderWithTheme(<Icon name="home" />, scheme)
    const svg = UNSAFE_root.findAllByType(Svg)[0]
    expect(svg.props.accessibilityElementsHidden).toBe(true)
    expect(svg.props.importantForAccessibility).toBe('no-hide-descendants')
    expect(svg.props.accessible).toBe(false)
  })

  it('defaults to the theme text colour, 24px grid, 1.75 stroke', () => {
    const { UNSAFE_root } = renderWithTheme(<Icon name="home" />, scheme)
    const svg = UNSAFE_root.findAllByType(Svg)[0]
    expect(svg.props.stroke).toBe(p.text)
    expect(svg.props.width).toBe(24)
    expect(svg.props.strokeWidth).toBe(1.75)
    expect(svg.props.viewBox).toBe('0 0 24 24')
  })

  it('accepts an explicit colour and size', () => {
    const { UNSAFE_root } = renderWithTheme(<Icon name="plus" size={18} color={p.accent} strokeWidth={2} />, scheme)
    const svg = UNSAFE_root.findAllByType(Svg)[0]
    expect(svg.props.stroke).toBe(p.accent)
    expect(svg.props.width).toBe(18)
    expect(svg.props.strokeWidth).toBe(2)
  })

  it('renders every icon in the set', () => {
    const { UNSAFE_root } = renderWithTheme(
      <>
        {ICON_NAMES.map((n) => (
          <Icon key={n} name={n} />
        ))}
      </>,
      scheme,
    )
    expect(UNSAFE_root.findAllByType(Svg)).toHaveLength(ICON_NAMES.length)
  })
})