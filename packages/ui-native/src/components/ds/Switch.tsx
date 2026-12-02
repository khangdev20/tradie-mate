import React, { useEffect, useRef } from 'react'
import { Animated, Pressable, View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { AppText } from './AppText'

export interface SwitchProps {
  value: boolean
  onValueChange: (next: boolean) => void
  /** Required when used on its own; SwitchRow supplies it */
  accessibilityLabel?: string
  disabled?: boolean
  testID?: string
}

const W = 52
const H = 32
const KNOB = 26

/** 52×32 switch: on = cta, off = track, white 26px knob. */
export function Switch({ value, onValueChange, accessibilityLabel, disabled, testID }: SwitchProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const reduced = useReducedMotion()
  const x = useRef(new Animated.Value(value ? 1 : 0)).current

  useEffect(() => {
    if (reduced) {
      x.setValue(value ? 1 : 0)
      return
    }
    Animated.timing(x, { toValue: value ? 1 : 0, duration: 160, useNativeDriver: true }).start()
  }, [value, reduced, x])

  const translateX = x.interpolate({ inputRange: [0, 1], outputRange: [3, W - KNOB - 3] })

  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={() => onValueChange(!value)}
      style={[styles.track, { backgroundColor: value ? colors.accent : colors.track }, disabled && styles.disabled]}
    >
      <Animated.View style={[styles.knob, { transform: [{ translateX }] }]} />
    </Pressable>
  )
}

export interface SwitchRowProps {
  title: string
  subtitle?: string
  value: boolean
  onValueChange: (next: boolean) => void
  disabled?: boolean
  divider?: boolean
  style?: StyleProp<ViewStyle>
  testID?: string
}

/** Settings row where the whole row toggles the switch. */
export function SwitchRow({ title, subtitle, value, onValueChange, disabled, divider = true, style, testID }: SwitchRowProps) {
  const styles = useStyles()
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={[styles.row, divider && styles.divider, style]}
    >
      <View style={styles.text}>
        <AppText variant="bodyStrong">{title}</AppText>
        {subtitle ? (
          <AppText variant="label" tone="muted" style={styles.subtitle}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none">
        <Switch value={value} onValueChange={onValueChange} disabled={disabled} />
      </View>
    </Pressable>
  )
}

const useStyles = makeStyles((t) => ({
  track: { width: W, height: H, borderRadius: H / 2, justifyContent: 'center' },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: t.colors.knob },
  disabled: { opacity: 0.45 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space.sm,
    minHeight: t.size.row,
    paddingVertical: t.space.s,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  text: { flex: 1 },
  subtitle: { marginTop: 1 },
}))
