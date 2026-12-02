import React from 'react'
import { AccessibilityInfo, Pressable, Text } from 'react-native'
import ReactNativeHapticFeedback from 'react-native-haptic-feedback'
import { useReducedMotion, useHaptics } from '../src'
import { render, screen, fireEvent, act } from '@testing-library/react-native'

function ReducedProbe() {
  const reduced = useReducedMotion()
  return <Text accessibilityLabel={`reduced:${reduced}`} />
}

describe('useReducedMotion', () => {
  it('reads the OS flag on mount', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true)
    render(<ReducedProbe />)
    expect(await screen.findByLabelText('reduced:true')).toBeTruthy()
  })

  it('follows reduceMotionChanged events', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false)
    let handler: ((value: boolean) => void) | undefined
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((event: string, cb: (v: boolean) => void) => {
      if (event === 'reduceMotionChanged') handler = cb
      return { remove: jest.fn() }
    }) as never)
    render(<ReducedProbe />)
    expect(await screen.findByLabelText('reduced:false')).toBeTruthy()
    act(() => handler?.(true))
    expect(screen.getByLabelText('reduced:true')).toBeTruthy()
  })
})

describe('useHaptics', () => {
  it('triggers the library with the right feedback types', () => {
    function Probe() {
      const { triggerLight, triggerMedium, triggerSuccess, triggerSelection } = useHaptics()
      return (
        <>
          <Pressable accessibilityLabel="light" onPress={triggerLight} />
          <Pressable accessibilityLabel="medium" onPress={triggerMedium} />
          <Pressable accessibilityLabel="success" onPress={triggerSuccess} />
          <Pressable accessibilityLabel="selection" onPress={triggerSelection} />
        </>
      )
    }
    render(<Probe />)
    fireEvent.press(screen.getByLabelText('light'))
    fireEvent.press(screen.getByLabelText('medium'))
    fireEvent.press(screen.getByLabelText('success'))
    fireEvent.press(screen.getByLabelText('selection'))
    const calls = (ReactNativeHapticFeedback.trigger as jest.Mock).mock.calls.map((c) => c[0])
    expect(calls).toEqual(['impactLight', 'impactMedium', 'notificationSuccess', 'selection'])
  })
})