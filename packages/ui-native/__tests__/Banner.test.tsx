import React from 'react'
import { Banner, lightPalette, darkPalette, type Palette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

const paletteFor = (scheme: string): Palette => (scheme === 'dark' ? darkPalette : lightPalette)

describe.each(SCHEMES)('Banner (%s)', (scheme) => {
  const p = paletteFor(scheme)

  it('danger tone is an alert with a polite live region and combined label', () => {
    renderWithTheme(
      <Banner tone="danger" title="Police check has expired" message="New jobs are paused until you upload a current one." />,
      scheme,
    )
    const alert = screen.getByRole('alert', {
      name: 'Police check has expired. New jobs are paused until you upload a current one.',
    })
    expect(alert.props.accessibilityLiveRegion).toBe('polite')
  })

  it('non-danger tones are not alerts', () => {
    renderWithTheme(<Banner tone="warning" title="White Card expires in 14 days" />, scheme)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByLabelText('White Card expires in 14 days')).toBeTruthy()
  })

  it('paints each tone from the palette', () => {
    const tones = [
      ['danger', p.dangerTint],
      ['warning', p.warnTint],
      ['positive', p.ctaTint],
      ['neutral', p.fill],
    ] as const
    for (const [tone, color] of tones) {
      const { UNSAFE_root, unmount } = renderWithTheme(<Banner tone={tone} title="x" />, scheme)
      const node = UNSAFE_root.find((n) => flat(n.props.style).borderRadius === 16)
      expect(flat(node.props.style).backgroundColor).toBe(color)
      unmount()
    }
  })

  it('pressable banner is a button with the spoken summary', () => {
    const onPress = jest.fn()
    renderWithTheme(
      <Banner layout="strip" tone="positive" title="Knock-off 4:30 PM" trailingText="8 h 30 min to go" onPress={onPress} />,
      scheme,
    )
    fireEvent.press(screen.getByRole('button', { name: 'Knock-off 4:30 PM. 8 h 30 min to go' }))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('strip layout keeps a 44px minimum height', () => {
    renderWithTheme(<Banner layout="strip" title="Knock-off 4:30 PM" />, scheme)
    const node = screen.UNSAFE_root.find((n) => flat(n.props.style).minHeight === 44)
    expect(node).toBeTruthy()
  })
})