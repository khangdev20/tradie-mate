import React from 'react'
import { ScrollView } from 'react-native'
import { Screen, ScreenFooter, AppText, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { screen } from '@testing-library/react-native'

describe.each(SCHEMES)('Screen (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('paints the canvas and 24px horizontal padding', () => {
    renderWithTheme(
      <Screen testID="s">
        <AppText>Body</AppText>
      </Screen>,
      scheme,
    )
    const root = screen.getByTestId('s')
    expect(flat(root.props.style).backgroundColor).toBe(p.bg)
    const padded = screen.UNSAFE_root.find((n) => flat(n.props.style).paddingHorizontal === 24)
    expect(padded).toBeTruthy()
  })

  it('renders header and footer outside the content', () => {
    renderWithTheme(
      <Screen header={<AppText>Header</AppText>} footer={<AppText>Footer</AppText>}>
        <AppText>Body</AppText>
      </Screen>,
      scheme,
    )
    expect(screen.getByText('Header')).toBeTruthy()
    expect(screen.getByText('Footer')).toBeTruthy()
    expect(screen.getByText('Body')).toBeTruthy()
  })

  it('uses a ScrollView only when scroll is set', () => {
    const { UNSAFE_root, unmount } = renderWithTheme(
      <Screen scroll>
        <AppText>Body</AppText>
      </Screen>,
      scheme,
    )
    expect(UNSAFE_root.findAllByType(ScrollView)).toHaveLength(1)
    unmount()
    const { UNSAFE_root: root2 } = renderWithTheme(
      <Screen>
        <AppText>Body</AppText>
      </Screen>,
      scheme,
    )
    expect(root2.findAllByType(ScrollView)).toHaveLength(0)
  })

  it('padded=false drops the horizontal padding', () => {
    renderWithTheme(
      <Screen padded={false} testID="s">
        <AppText>Body</AppText>
      </Screen>,
      scheme,
    )
    const padded = screen.UNSAFE_root.findAll((n) => flat(n.props.style).paddingHorizontal === 24)
    expect(padded).toHaveLength(0)
  })
})

describe.each(SCHEMES)('ScreenFooter (%s)', (scheme) => {
  it('respects the home indicator with a 16px floor', () => {
    renderWithTheme(
      <ScreenFooter>
        <AppText>Action</AppText>
      </ScreenFooter>,
      scheme,
    )
    const footer = screen.UNSAFE_root.find((n) => flat(n.props.style).paddingBottom === 28)
    expect(footer).toBeTruthy()
  })
})