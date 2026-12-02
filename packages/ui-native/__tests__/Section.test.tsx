import React from 'react'
import { SectionLabel, ListGroup, Divider, AppText, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('SectionLabel (%s)', (scheme) => {
  it('has header role and an optional labelled action', () => {
    const onActionPress = jest.fn()
    renderWithTheme(<SectionLabel label="Later today" actionLabel="See all" onActionPress={onActionPress} />, scheme)
    expect(screen.getByRole('header', { name: 'Later today' })).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'See all' }))
    expect(onActionPress).toHaveBeenCalledTimes(1)
  })

  it('shows meta text when there is no action', () => {
    renderWithTheme(<SectionLabel label="Today" meta="$1,240" />, scheme)
    expect(screen.getByText('$1,240')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe.each(SCHEMES)('ListGroup (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('adds the top hairline by default and can drop it', () => {
    const { UNSAFE_root, unmount } = renderWithTheme(
      <ListGroup>
        <AppText>Row</AppText>
      </ListGroup>,
      scheme,
    )
    const top = UNSAFE_root.find((n) => flat(n.props.style).borderTopWidth === 1)
    expect(flat(top.props.style).borderTopColor).toBe(p.hairline)
    unmount()
    const { UNSAFE_root: root2 } = renderWithTheme(
      <ListGroup topDivider={false}>
        <AppText>Row</AppText>
      </ListGroup>,
      scheme,
    )
    expect(root2.findAll((n) => flat(n.props.style).borderTopWidth === 1)).toHaveLength(0)
  })
})

describe.each(SCHEMES)('Divider (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('plain divider is a decorative hairline', () => {
    const { UNSAFE_root } = renderWithTheme(<Divider />, scheme)
    const line = UNSAFE_root.find((n) => flat(n.props.style).height === 1)
    expect(flat(line.props.style).backgroundColor).toBe(p.hairline)
    expect(line.props.accessible).toBe(false)
  })

  it('labelled divider reads its label', () => {
    renderWithTheme(<Divider label="or" />, scheme)
    expect(screen.getByText('or')).toBeTruthy()
  })
})