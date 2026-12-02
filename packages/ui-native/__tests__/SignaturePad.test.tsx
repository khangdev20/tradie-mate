import React from 'react'
import { SignaturePad } from '../src'
import { renderWithTheme, SCHEMES } from './helpers'
import { fireEvent, screen, act } from '@testing-library/react-native'

function touchAt(x: number, ts: number) {
  return {
    numberActiveTouches: 1,
    indexOfSingleActiveTouch: 0,
    mostRecentTimeStamp: ts,
    touchBank: [
      {
        touchActive: true,
        currentPageX: x,
        currentPageY: 0,
        previousPageX: 0,
        previousPageY: 0,
        currentTimeStamp: ts,
        previousTimeStamp: ts - 1,
        startTimeStamp: 0,
      },
    ],
  }
}

function drawStroke() {
  const canvas = screen.getByRole('image', { name: /Signature pad/ })
  act(() => {
    canvas.props.onResponderGrant({ nativeEvent: { locationX: 10, locationY: 20 }, touchHistory: touchAt(10, 1) })
    canvas.props.onResponderMove({ nativeEvent: { locationX: 30, locationY: 40 }, touchHistory: touchAt(30, 2) })
    canvas.props.onResponderRelease({ nativeEvent: {}, touchHistory: touchAt(30, 3) })
  })
}

describe.each(SCHEMES)('SignaturePad (%s)', (scheme) => {
  it('speaks who is signing and whether it is signed', () => {
    renderWithTheme(<SignaturePad signerName="Sarah Kowalski" />, scheme)
    expect(screen.getByRole('image', { name: 'Signature pad for Sarah Kowalski, not signed yet' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Clear signature', disabled: true })).toBeTruthy()
  })

  it('returns stroke paths (not an image) and enables Clear once signed', () => {
    const onChange = jest.fn()
    renderWithTheme(<SignaturePad signerName="Sarah Kowalski" onChange={onChange} />, scheme)
    drawStroke()
    expect(onChange).toHaveBeenCalledWith(['M10.0 20.0 L30.0 40.0'])
    expect(screen.getByRole('image', { name: 'Signature pad for Sarah Kowalski, signed' })).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'Clear signature', disabled: false }))
    expect(onChange).toHaveBeenLastCalledWith([])
  })

  it('hint copy is overridable', () => {
    renderWithTheme(<SignaturePad hint="Please sign here" />, scheme)
    expect(screen.getByText('Please sign here', { includeHiddenElements: true })).toBeTruthy()
  })
})