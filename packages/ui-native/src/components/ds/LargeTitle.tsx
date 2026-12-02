import React from 'react'
import { View } from 'react-native'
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

/** Tab-root heading: 28px title used on Today, Jobs, Invoices, Inbox. */
export function LargeTitle({ title, eyebrow, subtitle, eyebrowRight, right }: LargeTitleProps) {
  const styles = useStyles()
  return (
    <View style={styles.container}>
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
  // design-rules.json components.largeTitle: "top padding 52"
  container: { paddingTop: 52 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.sm },
  titleGap: { marginTop: 6 },
  title: { flexShrink: 1 },
  subtitle: { marginTop: 6 },
}))
