import React from 'react'
import { NavHeader, AppText } from '../src'
import { renderWithTheme, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('NavHeader (%s)', (scheme) => {
  it('title has header role; leading back button is labelled', () => {
    const onLeadingPress = jest.fn()
    renderWithTheme(<NavHeader title="Design catalog" onLeadingPress={onLeadingPress} />, scheme)
    expect(screen.getByRole('header', { name: 'Design catalog' })).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'Back' }))
    expect(onLeadingPress).toHaveBeenCalledTimes(1)
  })

  it('close leading reads Close and can be overridden', () => {
    const { unmount } = renderWithTheme(<NavHeader title="New job" leading="close" />, scheme)
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
    unmount()
    renderWithTheme(<NavHeader title="New job" leading="close" leadingLabel="Cancel" />, scheme)
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy()
  })

  it('leading none renders no leading button', () => {
    renderWithTheme(<NavHeader title="Inbox" leading="none" />, scheme)
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
  })

  it('text action is a labelled button; right node overrides it', () => {
    const onActionPress = jest.fn()
    const { unmount } = renderWithTheme(<NavHeader title="New job" actionLabel="Save" onActionPress={onActionPress} />, scheme)
    fireEvent.press(screen.getByRole('button', { name: 'Save' }))
    expect(onActionPress).toHaveBeenCalledTimes(1)
    unmount()
    renderWithTheme(<NavHeader title="New job" actionLabel="Save" right={<AppText>Custom</AppText>} />, scheme)
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect(screen.getByText('Custom')).toBeTruthy()
  })
})