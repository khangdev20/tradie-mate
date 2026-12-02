import React from 'react'
import { EmptyState } from '../src'
import { renderWithTheme, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('EmptyState (%s)', (scheme) => {
  it('shows title, message and the next action', () => {
    const onActionPress = jest.fn()
    renderWithTheme(
      <EmptyState
        icon="search"
        title="No customers match your search."
        message="Try a different name or suburb."
        actionLabel="Invite customers"
        onActionPress={onActionPress}
      />,
      scheme,
    )
    expect(screen.getByText('No customers match your search.')).toBeTruthy()
    expect(screen.getByText('Try a different name or suburb.')).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'Invite customers' }))
    expect(onActionPress).toHaveBeenCalledTimes(1)
  })

  it('renders without an action when none exists', () => {
    renderWithTheme(<EmptyState title="Nothing here yet" />, scheme)
    expect(screen.queryByRole('button')).toBeNull()
  })
})