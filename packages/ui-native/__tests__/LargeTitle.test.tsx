import React from 'react'
import { LargeTitle, IconButton } from '../src'
import { renderWithTheme, SCHEMES } from './helpers'
import { screen } from '@testing-library/react-native'

describe.each(SCHEMES)('LargeTitle (%s)', (scheme) => {
  it('title has header role; eyebrow and subtitle render', () => {
    renderWithTheme(
      <LargeTitle eyebrow="Tuesday 24 November" title="Good morning, Dave" subtitle="38 customers · 12 on the app" />,
      scheme,
    )
    expect(screen.getByRole('header', { name: 'Good morning, Dave' })).toBeTruthy()
    expect(screen.getByText('Tuesday 24 November')).toBeTruthy()
    expect(screen.getByText('38 customers · 12 on the app')).toBeTruthy()
  })

  it('supports right-hand controls and eyebrowRight', () => {
    renderWithTheme(
      <LargeTitle
        title="Inbox"
        eyebrow="Today"
        eyebrowRight={<IconButton icon="bell" accessibilityLabel="Notifications" />}
        right={<IconButton icon="search" accessibilityLabel="Search" />}
      />,
      scheme,
    )
    expect(screen.getByRole('button', { name: 'Search' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy()
  })
})