import React, { useRef, useState } from 'react'
import { PanResponder, Pressable, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native'
import Svg, { Line, Path } from 'react-native-svg'
import { makeStyles, useTheme } from '../../theme'
import { AppText } from './AppText'

export interface SignaturePadProps {
  /** Called with SVG path strings whenever a stroke ends or the pad is cleared */
  onChange?: (strokes: string[]) => void
  /** Who is signing, for the spoken label */
  signerName?: string
  hint?: string
  style?: StyleProp<ViewStyle>
  testID?: string
}

/**
 * Finger-drawn signature on a white card with a baseline.
 * UI only: returns stroke paths; turning them into an image is the caller's job.
 */
export function SignaturePad({ onChange, signerName, hint = 'Sign above the line', style, testID }: SignaturePadProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const [strokes, setStrokes] = useState<string[]>([])
  const [current, setCurrent] = useState('')
  const [size, setSize] = useState({ w: 0, h: 0 })
  const currentRef = useRef('')
  const strokesRef = useRef<string[]>([])
  const changeRef = useRef(onChange)
  changeRef.current = onChange

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // Keep the gesture when inside a ScrollView.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const { locationX, locationY } = e.nativeEvent
        currentRef.current = `M${locationX.toFixed(1)} ${locationY.toFixed(1)}`
        setCurrent(currentRef.current)
      },
      onPanResponderMove: (e) => {
        const { locationX, locationY } = e.nativeEvent
        currentRef.current += ` L${locationX.toFixed(1)} ${locationY.toFixed(1)}`
        setCurrent(currentRef.current)
      },
      onPanResponderRelease: () => {
        if (currentRef.current) {
          strokesRef.current = [...strokesRef.current, currentRef.current]
          setStrokes(strokesRef.current)
          changeRef.current?.(strokesRef.current)
        }
        currentRef.current = ''
        setCurrent('')
      },
    }),
  ).current

  const clear = () => {
    strokesRef.current = []
    setStrokes([])
    changeRef.current?.([])
  }

  const signed = strokes.length > 0
  const baseline = size.h * 0.78

  return (
    <View
      testID={testID}
      style={[styles.card, style]}
      onLayout={(e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      <View
        style={styles.canvas}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Signature pad${signerName ? ` for ${signerName}` : ''}, ${signed ? 'signed' : 'not signed yet'}`}
        accessibilityHint="Draw a signature with one finger"
        {...responder.panHandlers}
      >
        {size.w > 0 ? (
          <Svg width={size.w} height={size.h}>
            <Line x1={24} y1={baseline} x2={size.w - 24} y2={baseline} stroke={colors.hairlineStrong} strokeWidth={1} />
            {[...strokes, current].filter(Boolean).map((d, i) => (
              <Path key={i} d={d} fill="none" stroke={colors.ink} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
            ))}
          </Svg>
        ) : null}
      </View>
      <AppText variant="caption" tone="subtle" style={styles.hint} importantForAccessibility="no" accessibilityElementsHidden>
        {hint}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Clear signature"
        accessibilityState={{ disabled: !signed }}
        disabled={!signed}
        onPress={clear}
        style={({ pressed }) => [styles.clear, pressed && styles.pressed, !signed && styles.dim]}
      >
        <AppText variant="bodySm" weight="500">
          Clear
        </AppText>
      </Pressable>
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  card: {
    flex: 1,
    minHeight: 220,
    borderRadius: t.radius.panel,
    backgroundColor: t.scheme === 'dark' ? t.colors.fill : t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    overflow: 'hidden',
  },
  canvas: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  hint: { position: 'absolute', left: t.space.l, bottom: t.space.ml },
  clear: {
    position: 'absolute',
    right: t.space.s,
    top: t.space.s,
    minHeight: t.size.touch,
    paddingHorizontal: t.space.m,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  dim: { opacity: 0.4 },
}))
