import React from 'react'
import { PhotoStrip } from '../src'
import { renderWithTheme, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

const PHOTOS = [
  { id: 'p1', source: { uri: 'https://example.com/1.jpg' }, label: 'Kitchen sink' },
  { id: 'p2', source: { uri: 'https://example.com/2.jpg' } },
]

describe.each(SCHEMES)('PhotoStrip (%s)', (scheme) => {
  it('labels every tile and reports presses by id', () => {
    const onPhotoPress = jest.fn()
    renderWithTheme(<PhotoStrip photos={PHOTOS} onPhotoPress={onPhotoPress} />, scheme)
    fireEvent.press(screen.getByRole('imagebutton', { name: 'Kitchen sink' }))
    expect(onPhotoPress).toHaveBeenCalledWith('p1')
    fireEvent.press(screen.getByRole('imagebutton', { name: 'Photo 2' }))
    expect(onPhotoPress).toHaveBeenCalledWith('p2')
  })

  it('add tile is a labelled button with overridable copy', () => {
    const onAdd = jest.fn()
    const { unmount } = renderWithTheme(<PhotoStrip photos={[]} onAdd={onAdd} />, scheme)
    fireEvent.press(screen.getByRole('button', { name: 'Add photo' }))
    expect(onAdd).toHaveBeenCalledTimes(1)
    unmount()
    renderWithTheme(<PhotoStrip photos={[]} onAdd={onAdd} addLabel="Add receipt" />, scheme)
    expect(screen.getByRole('button', { name: 'Add receipt' })).toBeTruthy()
  })

  it('no add tile without onAdd', () => {
    renderWithTheme(<PhotoStrip photos={PHOTOS} />, scheme)
    expect(screen.queryByRole('button')).toBeNull()
  })
})