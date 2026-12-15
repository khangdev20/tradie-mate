import React from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { makeStyles } from '../../theme'
import { AppText } from './AppText'

export interface LargeTitleProps {
  title: string
  /** Small line above the title, e.g. "Tuesday 24 November" */
  eyebrow?: string
  /** Line under the title, e.g. "38 customers · 12 on the app" */
  subtitle?: string
  /** Right side of the eyebrow row (e.g. Online indicator) */
  eyebrowRight?: React.ReactNode
  /** Right side of the title row (e.g. search IconButton, "Mark all read") */
  right?: React.ReactNode
}

/** Board distance from the top of the screen to the title block (design-rules.json largeTitle). */
const BOARD_TOP = 52

/** Tab-root heading: 28px title used on Today, Jobs, Invoices, Inbox. */
export function LargeTitle({ title, eyebrow, subtitle, eyebrowRight, right }: LargeTitleProps) {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  // design-rules.json "top padding 52" is measured from the top of the screen, status bar
  // included. Callers already pad by the safe-area inset (+8), so only add what is left.
  const paddingTop = Math.max(0, BOARD_TOP - insets.top - 8)
  return (
    <View style={[styles.container, { paddingTop }]}>
      {eyebrow || eyebrowRight ? (
        <View style={styles.row}>
          <AppText variant="label" tone="muted">
            {eyebrow}
          </AppText>
          {eyebrowRight}
        </View>
      ) : null}
      <View style={[styles.row, eyebrow ? styles.titleGap : null]}>
        <AppText variant="title" accessibilityRole="header" style={styles.title}>
          {title}
        </AppText>
        {right}
      </View>
      {subtitle ? (
        <AppText variant="bodySm" tone="muted" style={styles.subtitle}>
          {subtitle}
        </AppText>
      ) : null}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  container: {},
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.sm },
  titleGap: { marginTop: 6 },
  title: { flexShrink: 1 },
  subtitle: { marginTop: 6 },
}))
