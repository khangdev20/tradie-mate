import React, { useEffect, useRef } from 'react'
import { Animated, View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { AppText } from './AppText'
import { Icon } from './Icon'

export type TapToPayState = 'ready' | 'reading' | 'done' | 'failed'

export interface TapToPayStatusProps {
  state: TapToPayState
  headline: string
  message?: string
  style?: StyleProp<ViewStyle>
}

/** Large status panel for Collect payment: 112px circle + headline, announced on change. */
export function TapToPayStatus({ state, headline, message, style }: TapToPayStatusProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const reduced = useReducedMotion()
  const pulse = useRef(new Animated.Value(1)).current

  useEffect(() => {
    if (state !== 'reading' || reduced) {
      pulse.setValue(state === 'reading' ? 0.6 : 1)
      return
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.55, duration: 600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [state, reduced, pulse])

  const done = state === 'done'
  const failed = state === 'failed'
  const circleBg = done ? colors.accent : failed ? colors.dangerTint : colors.surface

  return (
    <View
      style={[styles.panel, style]}
      accessible
      accessibilityRole={failed ? 'alert' : 'summary'}
      accessibilityLabel={[headline, message].filter(Boolean).join('. ')}
      accessibilityLiveRegion="polite"
    >
      <Animated.View style={[styles.circle, { backgroundColor: circleBg, opacity: pulse }]}>
        <Icon
          name={done ? 'check' : failed ? 'close' : 'contactless'}
          size={44}
          strokeWidth={2.5}
          color={done ? colors.onAccent : failed ? colors.dangerText : colors.text}
        />
      </Animated.View>
      <View style={styles.text}>
        <AppText variant="heading" align="center">
          {headline}
        </AppText>
        {message ? (
          <AppText variant="bodySm" tone="muted" align="center" style={styles.message}>
            {message}
          </AppText>
        ) : null}
      </View>
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  panel: {
    flex: 1,
    minHeight: 280,
    borderRadius: t.radius.panel,
    backgroundColor: t.colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space.l,
    paddingHorizontal: t.space.l,
  },
  circle: { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center' },
  text: { alignItems: 'center' },
  message: { marginTop: 6 },
}))
