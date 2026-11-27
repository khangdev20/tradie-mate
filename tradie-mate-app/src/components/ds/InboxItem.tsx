import React from 'react'
import { View } from 'react-native'
import { makeStyles } from '../../theme'
import { AppText } from './AppText'
import { StatusDot } from './Status'

export interface InboxItemProps {
  title: string
  body?: string
  time: string
  unread?: boolean
  /** Inline actions (Buttons), e.g. Accept / View details / Renew now */
  actions?: React.ReactNode
  divider?: boolean
}

/** Notification row: unread dot, title + time, body, optional inline actions. */
export function InboxItem({ title, body, time, unread, actions, divider = true }: InboxItemProps) {
  const styles = useStyles()
  return (
    <View style={[styles.row, divider && styles.divider]}>
      <View
        style={styles.dot}
        accessible
        accessibilityLabel={`${unread ? 'Unread. ' : ''}${title}. ${body ?? ''} ${time}`}
      >
        <StatusDot size={8} hollow={!unread} />
      </View>
      <View style={styles.body}>
        <View style={styles.head} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <AppText variant="bodyStrong" weight={unread ? '500' : '400'} style={styles.title}>
            {title}
          </AppText>
          <AppText variant="caption" tone="subtle" style={styles.time}>
            {time}
          </AppText>
        </View>
        {body ? (
          <AppText
            variant="label"
            tone="muted"
            style={styles.text}
            importantForAccessibility="no"
            accessibilityElementsHidden
          >
            {body}
          </AppText>
        ) : null}
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', gap: 14, paddingVertical: 18 },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  dot: { paddingTop: 7 },
  body: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', justifyContent: 'space-between', gap: t.space.s },
  title: { flex: 1 },
  time: { lineHeight: 22 },
  text: { marginTop: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, marginTop: t.space.sm },
}))
