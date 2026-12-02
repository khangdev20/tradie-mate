import React from 'react'
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles } from '../../theme'

export type CardTone = 'fill' | 'soft' | 'surface' | 'ctaTint'

export interface CardProps {
  children: React.ReactNode
  /** fill = #F3F2EE (default), soft = #F1EFE8, surface = white with hairline, ctaTint = pale green */
  tone?: CardTone
  /** 'lg' = 24px (Next job card), 'md' = 20px (default), 'sm' = 14px horizontal (summary strip) */
  padding?: 'sm' | 'md' | 'lg'
  onPress?: () => void
  accessibilityLabel?: string
  accessibilityHint?: string
  style?: StyleProp<ViewStyle>
  testID?: string
}

/** Flat card: no border, no shadow, radius 16. */
export function Card({
  children,
  tone = 'fill',
  padding = 'md',
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: CardProps) {
  const styles = useStyles()
  const composed = [styles.base, styles[tone], styles[`pad_${padding}` as const], style]
  if (onPress) {
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        onPress={onPress}
        style={({ pressed }) => [...composed, pressed && styles.pressed]}
      >
        {children}
      </Pressable>
    )
  }
  return (
    <View testID={testID} style={composed}>
      {children}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  base: { borderRadius: t.radius.card },
  fill: { backgroundColor: t.colors.fill },
  soft: { backgroundColor: t.colors.fillSoft },
  surface: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.hairline },
  ctaTint: { backgroundColor: t.colors.ctaTint },
  pad_sm: { paddingVertical: t.space.sm, paddingHorizontal: 14 },
  pad_md: { padding: t.space.ml },
  pad_lg: { padding: t.space.l },
  pressed: { opacity: 0.85 },
}))
