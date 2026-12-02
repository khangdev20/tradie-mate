import React, { useRef, useState } from 'react'
import { Animated, PanResponder, View, type LayoutChangeEvent } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { useHaptics } from '../../hooks/useHaptics'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { AppText } from './AppText'
import { Icon } from './Icon'

export interface SlideActionProps {
  label: string
  onComplete: () => void
  /** Spoken hint; screen-reader users double-tap instead of sliding */
  accessibilityHint?: string
  disabled?: boolean
  testID?: string
}

const H = 64
const KNOB = 52
const PAD = 6

/**
 * "Slide to start commute". Guards against accidental taps in a pocket.
 * VoiceOver/TalkBack: exposes an `activate` action so a double-tap completes it.
 */
export function SlideAction({ label, onComplete, accessibilityHint, disabled, testID }: SlideActionProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const reduced = useReducedMotion()
  const { triggerSuccess } = useHaptics()
  const [width, setWidth] = useState(0)
  const x = useRef(new Animated.Value(0)).current
  const maxRef = useRef(0)
  const doneRef = useRef(onComplete)
  doneRef.current = onComplete
  // PanResponder is created once, so read live props through refs.
  const disabledRef = useRef(disabled)
  disabledRef.current = disabled
  const reducedRef = useRef(reduced)
  reducedRef.current = reduced

  const finish = () => {
    triggerSuccess()
    doneRef.current()
    // Reset after the parent has had a chance to navigate away.
    setTimeout(() => x.setValue(0), 400)
  }

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !disabledRef.current,
      onMoveShouldSetPanResponder: () => !disabledRef.current,
      // Keep the gesture when inside a ScrollView.
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => x.setValue(Math.min(Math.max(0, g.dx), maxRef.current)),
      onPanResponderRelease: (_, g) => {
        const max = maxRef.current
        if (g.dx >= max * 0.85) {
          if (reducedRef.current) {
            x.setValue(max)
            finish()
          } else {
            Animated.timing(x, { toValue: max, duration: 120, useNativeDriver: true }).start(finish)
          }
        } else if (reducedRef.current) {
          x.setValue(0)
        } else {
          Animated.spring(x, { toValue: 0, useNativeDriver: true }).start()
        }
      },
    }),
  ).current

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width
    setWidth(w)
    maxRef.current = Math.max(0, w - KNOB - PAD * 2)
  }

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint ?? 'Double tap to confirm'}
      accessibilityState={{ disabled: !!disabled }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'activate' && !disabled) finish()
      }}
      onLayout={onLayout}
      style={[styles.track, disabled && styles.disabled]}
    >
      <AppText variant="bodyStrong" tone="onAccent" style={styles.label}>
        {label}
      </AppText>
      {width > 0 ? (
        <Animated.View {...responder.panHandlers} style={[styles.knob, { transform: [{ translateX: x }] }]}>
          <Icon name="chevronRight" color={colors.accent} />
        </Animated.View>
      ) : null}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  track: {
    height: H,
    borderRadius: H / 2,
    backgroundColor: t.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { paddingLeft: 44 },
  knob: {
    position: 'absolute',
    left: PAD,
    top: PAD,
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: t.colors.knob,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.45 },
}))
