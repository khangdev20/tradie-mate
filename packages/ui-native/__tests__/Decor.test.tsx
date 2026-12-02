import React from 'react'
import { BrandMark, ChatBubble, ScanFrame } from '../src'
import { renderWithTheme, SCHEMES } from './helpers'
import { screen } from '@testing-library/react-native'

describe.each(SCHEMES)('BrandMark (%s)', (scheme) => {
  it('is an image labelled TradieMate; wordmark can be hidden', () => {
    const { unmount } = renderWithTheme(<BrandMark />, scheme)
    expect(screen.getByRole('image', { name: 'TradieMate' })).toBeTruthy()
    expect(screen.getByText('TradieMate', { includeHiddenElements: true })).toBeTruthy()
    unmount()
    renderWithTheme(<BrandMark showName={false} />, scheme)
    expect(screen.queryByText('TradieMate')).toBeNull()
  })
})

describe.each(SCHEMES)('ChatBubble (%s)', (scheme) => {
  it('reads the text with an optional spoken prefix', () => {
    const { unmount } = renderWithTheme(
      <ChatBubble accessibilityLabelPrefix="Auto-reply preview" text="Hi, it's Dave. I've knocked off for the day." />,
      scheme,
    )
    expect(screen.getByLabelText("Auto-reply preview: Hi, it's Dave. I've knocked off for the day.")).toBeTruthy()
    unmount()
    renderWithTheme(<ChatBubble text="See you tomorrow" />, scheme)
    expect(screen.getByLabelText('See you tomorrow')).toBeTruthy()
  })
})

describe.each(SCHEMES)('ScanFrame (%s)', (scheme) => {
  it('reads title and message as one element', () => {
    renderWithTheme(<ScanFrame title="Receipt scanned" message="Check the details below" />, scheme)
    expect(screen.getByLabelText('Receipt scanned. Check the details below')).toBeTruthy()
    expect(screen.getByText('Receipt scanned')).toBeTruthy()
  })
})