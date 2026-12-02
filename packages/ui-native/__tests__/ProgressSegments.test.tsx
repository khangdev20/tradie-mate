import React from 'react'
import { ProgressSegments, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { screen } from '@testing-library/react-native'

describe.each(SCHEMES)('ProgressSegments (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('is a progressbar whose label states the count', () => {
    renderWithTheme(
      <ProgressSegments accessibilityLabel="4 of 7 ready" items={['positive', 'positive', 'positive', 'positive', 'warning', 'danger', 'todo']} />,
      scheme,
    )
    expect(screen.getByRole('progressbar', { name: '4 of 7 ready' })).toBeTruthy()
  })

  it('renders one 6px segment per item; todo uses the track colour', () => {
    renderWithTheme(
      <ProgressSegments accessibilityLabel="1 of 2 ready" items={['positive', 'todo']} />,
      scheme,
    )
    const segments = screen.UNSAFE_root.findAll((n) => typeof n.type === 'string' && flat(n.props.style).height === 6)
    expect(segments).toHaveLength(2)
    expect(flat(segments[0].props.style).backgroundColor).toBe(p.positiveDot)
    expect(flat(segments[1].props.style).backgroundColor).toBe(p.track)
  })
})