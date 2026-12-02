import React from 'react'
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles } from '../../theme'
import { AppText, type TextTone } from './AppText'
import { StatusDot } from './Status'

export interface LineItemProps {
  name: string
  /** e.g. "1.5 hrs × $95.00" */
  detail?: string
  amount: string
  onPress?: () => void
  divider?: boolean
}

/** 72px invoice/quote line: bold name + qty detail, bold amount on the right. */
export function LineItem({ name, detail, amount, onPress, divider = true }: LineItemProps) {
  const styles = useStyles()
  const body = (
    <>
      <View style={styles.flex}>
        <AppText variant="navTitle">{name}</AppText>
        {detail ? (
          <AppText variant="label" tone="muted" style={styles.detail}>
            {detail}
          </AppText>
        ) : null}
      </View>
      <AppText variant="navTitle">{amount}</AppText>
    </>
  )
  const rowStyle = [styles.line, divider && styles.divider]
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${detail ?? ''}, ${amount}`}
        accessibilityHint="Edits this item"
        onPress={onPress}
        style={({ pressed }) => [...rowStyle, pressed && styles.pressed]}
      >
        {body}
      </Pressable>
    )
  }
  return (
    <View style={rowStyle} accessible accessibilityLabel={`${name}, ${detail ?? ''}, ${amount}`}>
      {body}
    </View>
  )
}

export interface SummaryLine {
  label: string
  value: string
}

export interface AmountSummaryProps {
  /** Subtotal, GST… */
  lines: SummaryLine[]
  totalLabel?: string
  total: string
  /** Small status line under the total, e.g. "Syncs to Xero when paid" */
  note?: string
  style?: StyleProp<ViewStyle>
}

/** Subtotal / GST rows, then a hairline and a 40px total. */
export function AmountSummary({ lines, totalLabel = 'Total', total, note, style }: AmountSummaryProps) {
  const styles = useStyles()
  return (
    <View style={style}>
      {lines.map((l) => (
        <View key={l.label} style={styles.sum} accessible accessibilityLabel={`${l.label}, ${l.value}`}>
          <AppText variant="bodySm" tone="muted">
            {l.label}
          </AppText>
          <AppText variant="bodySm" tone="muted">
            {l.value}
          </AppText>
        </View>
      ))}
      <View style={styles.total} accessible accessibilityLabel={`${totalLabel}, ${total}`}>
        <AppText variant="bodySm" tone="muted">
          {totalLabel}
        </AppText>
        <AppText variant="hero">{total}</AppText>
      </View>
      {note ? (
        <View style={styles.note}>
          <StatusDot tone="positive" />
          <AppText variant="caption" tone="muted">
            {note}
          </AppText>
        </View>
      ) : null}
    </View>
  )
}

export interface KeyValueProps {
  label: string
  value: string
  valueTone?: TextTone
  /** Bold value (Profit, GST to pay) */
  strong?: boolean
  divider?: boolean
}

/** Compact report row: label left, value right (Tax report, Cash paid, Deadlines). */
export function KeyValue({ label, value, valueTone = 'default', strong, divider = true }: KeyValueProps) {
  const styles = useStyles()
  return (
    <View style={[styles.kv, divider && styles.divider]} accessible accessibilityLabel={`${label}, ${value}`}>
      <AppText variant="body" tone={strong ? 'default' : 'muted'} weight={strong ? '500' : '400'} style={styles.flex}>
        {label}
      </AppText>
      <AppText variant="body" weight={strong ? '600' : '500'} tone={valueTone}>
        {value}
      </AppText>
    </View>
  )
}

export interface HeroValueProps {
  label?: string
  value: string
  /** Smaller trailing unit, e.g. "AM" or "PM" */
  suffix?: string
  /** Line under the value, e.g. "+12% on last week" */
  delta?: string
  deltaTone?: TextTone
  size?: 'display' | 'hero'
  /** Right-aligned control on the label row (e.g. a Switch) */
  labelRight?: React.ReactNode
  style?: StyleProp<ViewStyle>
}

/** Big headline figure: "$1,880", "8:00 AM", "4 of 7 ready". */
export function HeroValue({ label, value, suffix, delta, deltaTone = 'accent', size = 'hero', labelRight, style }: HeroValueProps) {
  const styles = useStyles()
  return (
    <View style={style}>
      {label || labelRight ? (
        <View style={styles.labelRow}>
          <AppText variant="label" tone="muted">
            {label}
          </AppText>
          {labelRight}
        </View>
      ) : null}
      <View accessible accessibilityLabel={[label, `${value}${suffix ? ` ${suffix}` : ''}`, delta].filter(Boolean).join(', ')}>
        <AppText variant={size} style={label ? styles.valueGap : undefined}>
          {value}
          {suffix ? (
            <AppText variant="headline" tone="muted" style={styles.suffix}>
              {' '}
              {suffix}
            </AppText>
          ) : null}
        </AppText>
        {delta ? (
          <AppText variant="label" weight="500" tone={deltaTone} style={styles.delta}>
            {delta}
          </AppText>
        ) : null}
      </View>
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: t.space.m, minHeight: t.size.rowLg },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  detail: { marginTop: 1 },
  pressed: { opacity: 0.7 },
  sum: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: t.space.xs },
  total: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingTop: t.space.sm,
    marginTop: t.space.s,
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
  },
  note: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: t.space.xs },
  kv: { flexDirection: 'row', alignItems: 'baseline', gap: t.space.m, minHeight: t.size.touch, paddingVertical: 10 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  valueGap: { marginTop: 2 },
  delta: { marginTop: 2 },
  suffix: { fontSize: t.type.headline.fontSize, letterSpacing: 0 },
}))
