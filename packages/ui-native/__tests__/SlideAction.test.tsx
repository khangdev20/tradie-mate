import React from 'react'
import { Animated } from 'react-native'
import { SlideAction } from '../src'
import { renderWithTheme, mockReduceMotion, SCHEMES } from './helpers'
import { fireEvent, screen, act } from '@testing-library/react-native'

describe.each(SCHEMES)('SlideAction (%s)', (scheme) => {
  it('is adjustable with an activate action for screen-reader users', () => {
    const onComplete = jest.fn()
    renderWithTheme(<SlideAction label="Slide to start commute" onComplete={onComplete} />, scheme)
    const node = screen.getByRole('adjustable', { name: 'Slide to start commute' })
    expect(node.props.accessibilityActions).toEqual([{ name: 'activate' }])
    expect(node.props.accessibilityHint).toBe('Double tap to confirm')
    fireEvent(node, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } })
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('disabled blocks the activate action', () => {
    const onComplete = jest.fn()
    renderWithTheme(<SlideAction label="Slide to start commute" disabled onComplete={onComplete} />, scheme)
    const node = screen.getByRole('adjustable', { name: 'Slide to start commute', disabled: true })
    fireEvent(node, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } })
    expect(onComplete).not.toHaveBeenCalled()
  })
})

describe('SlideAction reduced motion', () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => {
    act(() => jest.runAllTimers())
    jest.useRealTimers()
  })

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

  function slidePastThreshold() {
    const track = screen.getByRole('adjustable', { name: 'Slide to start commute' })
    fireEvent(track, 'layout', { nativeEvent: { layout: { width: 300, height: 64 } } })
    const knob = screen.UNSAFE_root.find((n) => typeof n.props.onResponderRelease === 'function')
    act(() => {
      knob.props.onResponderGrant({ nativeEvent: {}, touchHistory: touchAt(0, 1) })
      knob.props.onResponderMove({ nativeEvent: {}, touchHistory: touchAt(240, 2) })
      knob.props.onResponderRelease({ nativeEvent: {}, touchHistory: touchAt(240, 3) })
    })
  }

  it('completes without Animated.timing when Reduce Motion is on', async () => {
    mockReduceMotion(true)
    const timing = jest.spyOn(Animated, 'timing')
    const onComplete = jest.fn()
    renderWithTheme(<SlideAction label="Slide to start commute" onComplete={onComplete} />)
    await act(async () => {})
    slidePastThreshold()
    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(timing).not.toHaveBeenCalled()
  })

  it('animates the knob with Animated.timing when Reduce Motion is off', async () => {
    mockReduceMotion(false)
    const timing = jest.spyOn(Animated, 'timing')
    renderWithTheme(<SlideAction label="Slide to start commute" onComplete={() => {}} />)
    await act(async () => {})
    slidePastThreshold()
    expect(timing).toHaveBeenCalled()
  })
})