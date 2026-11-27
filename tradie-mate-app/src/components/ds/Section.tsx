import React from 'react'
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles } from '../../theme'
import { AppText } from './AppText'

export interface SectionLabelProps {
  label: string
  /** Right-aligned text action, e.g. "See all" */
  actionLabel?: string
  onActionPress?: () => void
  /** Right-aligned plain text, e.g. day total */
  meta?: string
  style?: StyleProp<ViewStyle>
}

/** 14px muted group label ("Later today", "Payments", "Today · Tue 24 Nov"). */
export function SectionLabel({ label, actionLabel, onActionPress, meta, style }: SectionLabelProps) {
  const styles = useStyles()
  return (
    <View style={[styles.row, style]}>
      <AppText variant="label" tone="muted" accessibilityRole="header">
        {label}
      </AppText>
      {actionLabel ? (
        <Pressable accessibilityRole="button" onPress={onActionPress} hitSlop={12}>
          <AppText variant="label" weight="500" tone="accent">
            {actionLabel}
          </AppText>
        </Pressable>
      ) : meta ? (
        <AppText variant="label" tone="muted">
          {meta}
        </AppText>
      ) : null}
    </View>
  )
}

export interface ListGroupProps {
  children: React.ReactNode
  /** Hairline above the first row. Default true. */
  topDivider?: boolean
  style?: StyleProp<ViewStyle>
}

/** Wraps ListRows; adds the top hairline the design puts above each list. */
export function ListGroup({ children, topDivider = true, style }: ListGroupProps) {
  const styles = useStyles()
  return <View style={[topDivider && styles.top, style]}>{children}</View>
}

export interface DividerProps {
  /** Centred label, e.g. "or" */
  label?: string
  style?: StyleProp<ViewStyle>
}

export function Divider({ label, style }: DividerProps) {
  const styles = useStyles()
  if (!label) return <View style={[styles.line, style]} accessible={false} />
  return (
    <View style={[styles.labelled, style]}>
      <View style={[styles.line, styles.flex]} />
      <AppText variant="label" tone="muted">
        {label}
      </AppText>
      <View style={[styles.line, styles.flex]} />
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: t.space.s },
  top: { borderTopWidth: 1, borderTopColor: t.colors.hairline },
  line: { height: 1, backgroundColor: t.colors.hairline },
  labelled: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  flex: { flex: 1 },
}))
