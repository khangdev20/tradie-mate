import React from 'react'
import { View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles } from '../../theme'
import { AppText } from './AppText'

export interface Stat {
  value: string
  label: string
}

export interface StatStripProps {
  items: Stat[]
  /** 'valueFirst' (Today: "3 / Jobs") or 'labelFirst' (Earnings: "Jobs / 9") */
  order?: 'valueFirst' | 'labelFirst'
  style?: StyleProp<ViewStyle>
}

/** Row of 2–4 figures between hairlines, split by vertical hairlines. */
export function StatStrip({ items, order = 'valueFirst', style }: StatStripProps) {
  const styles = useStyles()
  return (
    <View style={[styles.root, style]}>
      {items.map((item, i) => (
        <View
          key={item.label}
          accessible
          accessibilityLabel={`${item.label}: ${item.value}`}
          style={[styles.cell, i > 0 && styles.cellDivider, i < items.length - 1 && styles.cellBeforeDivider]}
        >
          {order === 'labelFirst' ? (
            <>
              <AppText variant="label" tone="muted">
                {item.label}
              </AppText>
              <AppText variant="stat" style={styles.valueBelow} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                {item.value}
              </AppText>
            </>
          ) : (
            <>
              <AppText variant="stat" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                {item.value}
              </AppText>
              <AppText variant="caption" tone="muted">
                {item.label}
              </AppText>
            </>
          )}
        </View>
      ))}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  root: {
    flexDirection: 'row',
    paddingVertical: t.space.m,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: t.colors.hairline,
  },
  // Columns grow from their content, so a long amount gets room and a lone count does not hog a third
  cell: { flexGrow: 1, flexShrink: 1 },
  cellBeforeDivider: { paddingRight: t.space.m },
  cellDivider: { borderLeftWidth: 1, borderLeftColor: t.colors.hairline, paddingLeft: t.space.m },
  valueBelow: { marginTop: 2 },
}))
