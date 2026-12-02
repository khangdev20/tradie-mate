import React from 'react'
import { View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles, useTheme, type Palette } from '../../theme'
import { AppText } from './AppText'

export type StatusTone = 'positive' | 'warning' | 'danger' | 'neutral' | 'muted'

const DOT: Record<StatusTone, keyof Palette> = {
  positive: 'positiveDot',
  warning: 'warnDot',
  danger: 'dangerDot',
  neutral: 'neutralDot',
  muted: 'neutralDot',
}

export interface StatusDotProps {
  tone?: StatusTone
  /** Hollow ring (read notification, offline-queued) */
  hollow?: boolean
  size?: number
}

export function StatusDot({ tone = 'positive', hollow, size = 7 }: StatusDotProps) {
  const { colors } = useTheme()
  const styles = useStyles()
  return (
    <View
      accessible={false}
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: colors[DOT[tone]], borderColor: colors.hairlineStrong },
        hollow && styles.hollow,
      ]}
    />
  )
}

export interface StatusTextProps {
  label: string
  tone?: StatusTone
  /** 'strong' = 14px/500 coloured (Documents), 'quiet' = 13–14px muted text with coloured dot (Online, Xero sync) */
  emphasis?: 'strong' | 'quiet'
  size?: 'sm' | 'md'
  style?: StyleProp<ViewStyle>
}

/** The design never uses filled badges: status is a 7px dot plus words. */
export function StatusText({ label, tone = 'positive', emphasis = 'strong', size = 'md', style }: StatusTextProps) {
  const styles = useStyles()
  const textTone =
    emphasis === 'quiet' || tone === 'neutral' || tone === 'muted'
      ? 'muted'
      : tone === 'positive'
        ? 'accent'
        : tone === 'warning'
          ? 'warning'
          : 'danger'
  return (
    <View style={[styles.row, style]}>
      <StatusDot tone={tone} />
      <AppText variant={size === 'sm' ? 'caption' : 'label'} weight={emphasis === 'strong' ? '500' : '400'} tone={textTone}>
        {label}
      </AppText>
    </View>
  )
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  hollow: { backgroundColor: 'transparent', borderWidth: 1.5 },
}))
