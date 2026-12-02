import React from 'react'
import { InboxItem, Button } from '../src'
import { renderWithTheme, SCHEMES } from './helpers'
import { screen } from '@testing-library/react-native'

describe.each(SCHEMES)('InboxItem (%s)', (scheme) => {
  it('announces unread in text, not only by the dot', () => {
    renderWithTheme(
      <InboxItem unread title="New job assigned" body="Hot water service, Milton · 1:00 PM" time="2 min" />,
      scheme,
    )
    const label = screen.getByLabelText(/^Unread\. New job assigned\./)
    expect(label.props.accessibilityLabel).toContain('2 min')
  })

  it('read items do not say Unread', () => {
    renderWithTheme(<InboxItem title="Payment received · $308.00" body="Leaking tap, Toowong" time="7:40 AM" />, scheme)
    const label = screen.getByLabelText(/^Payment received/)
    expect(label.props.accessibilityLabel).not.toContain('Unread')
  })

  it('renders inline actions', () => {
    renderWithTheme(
      <InboxItem
        unread
        title="New job assigned"
        time="2 min"
        actions={
          <>
            <Button label="Accept" size="sm" fullWidth={false} />
            <Button label="View details" variant="secondary" size="sm" fullWidth={false} />
          </>
        }
      />,
      scheme,
    )
    expect(screen.getByRole('button', { name: 'Accept' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'View details' })).toBeTruthy()
  })
})