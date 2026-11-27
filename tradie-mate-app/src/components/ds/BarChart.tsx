import React from 'react'
import { View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { AppText } from './AppText'

export interface BarChartProps {
  values: number[]
  labels: string[]
  /** Index drawn in the accent colour. Defaults to the last bar (current period). */
  highlightIndex?: number
  /** Spoken summary, e.g. "Earnings by day this week, highest Friday $560" */
  accessibilityLabel: string
  height?: number
  style?: StyleProp<ViewStyle>
}

/** Simple bar chart (Earnings). Zero values render as a 2px stub. */
export function BarChart({ values, labels, highlightIndex, accessibilityLabel, height = 90, style }: BarChartProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const max = Math.max(1, ...values)
  const active = highlightIndex ?? values.length - 1
  const gap = values.length > 8 ? 6 : values.length > 5 ? 14 : 20

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={style}>
      <View style={[styles.bars, { height, gap }]}>
        {values.map((v, i) => {
          const h = v === 0 ? 2 : Math.max(4, Math.round((v / max) * (height - 6)))
          const bg = i === active ? colors.chartBarActive : v === 0 ? colors.chartBarEmpty : colors.chartBar
          return <View key={i} style={[styles.bar, v === 0 && styles.barEmpty, { height: h, backgroundColor: bg }]} />
        })}
      </View>
      <View style={[styles.labels, { gap }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {labels.map((l, i) => (
          <AppText key={`${l}-${i}`} variant="micro" tone="subtle" weight="400" align="center" style={styles.label}>
            {l}
          </AppText>
        ))}
      </View>
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  bars: { flexDirection: 'row', alignItems: 'flex-end', borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  bar: { flex: 1, borderRadius: 8 },
  barEmpty: { borderRadius: 1 },
  labels: { flexDirection: 'row', marginTop: 6 },
  label: { flex: 1 },
}))
