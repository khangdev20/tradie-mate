import React from 'react'
import { View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import type { StatusTone } from './Status'

export interface ProgressSegmentsProps {
  /** One entry per checklist item; 'todo' renders an empty track segment */
  items: Array<StatusTone | 'todo'>
  /** Spoken summary, e.g. "4 of 7 ready" */
  accessibilityLabel: string
  style?: StyleProp<ViewStyle>
}

/** Segmented 6px progress bar (Ready for jobs). */
export function ProgressSegments({ items, accessibilityLabel, style }: ProgressSegmentsProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const color = (s: StatusTone | 'todo') =>
    s === 'positive'
      ? colors.positiveDot
      : s === 'warning'
        ? colors.warnDot
        : s === 'danger'
          ? colors.dangerDot
          : colors.track
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} style={[styles.row, style]}>
      {items.map((s, i) => (
        <View key={i} style={[styles.seg, { backgroundColor: color(s) }]} />
      ))}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', gap: t.space.xs },
  seg: { flex: 1, height: 6, borderRadius: 3 },
}))
