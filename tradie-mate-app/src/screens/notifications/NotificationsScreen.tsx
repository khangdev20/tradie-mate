import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, RefreshControl, View } from 'react-native'
import {
  AppText,
  Banner,
  Button,
  EmptyState,
  InboxItem,
  NavHeader,
  Screen,
  SectionLabel,
  StatusText,
  type TextTone,
  makeStyles,
  useTheme,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'

interface Notification {
  id: string
  type: string
  title: string
  body: string
  isRead: boolean
  createdAt: string
  data?: Record<string, unknown> | null
}

/** What a notification points at, from the ids Core puts in `data` (NotificationService.notifyTradie). */
type NotificationTarget = { kind: 'job'; jobId: string } | { kind: 'documents' } | null

const DOCUMENT_TYPES = new Set(['DOC_EXPIRING', 'DOC_EXPIRED'])
/** Job requests: Core creates a DRAFT job from a call and asks the tradie to confirm it. */
const JOB_REQUEST_TYPES = new Set(['CALL_JOB_CREATED'])
const JOB_TYPES = new Set(['CALL_JOB_CREATED', 'JOB_ASSIGNED', 'JOB_REMINDER'])

function idFrom(data: Record<string, unknown> | undefined, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = data?.[key]
    if (typeof value === 'string' && value) return value
  }
  return null
}

export function notificationTarget(item: { type: string; data?: Record<string, unknown> | null }): NotificationTarget {
  const data = item.data ?? undefined
  if (DOCUMENT_TYPES.has(item.type)) return { kind: 'documents' }
  const jobId = idFrom(data, 'jobId', 'job_id')
  if (jobId && JOB_TYPES.has(item.type)) return { kind: 'job', jobId }
  return null
}

function InlineAction({ label, accessibilityLabel, tone = 'default', flush, onPress }: {
  label: string
  accessibilityLabel?: string
  tone?: TextTone
  /** First action in the row: lines up with the body text (board "Renew now") */
  flush?: boolean
  onPress: () => void
}) {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => [styles.inlineAction, flush && styles.flush, pressed && styles.pressed]}
    >
      <AppText variant="bodySm" weight="500" tone={tone}>
        {label}
      </AppText>
    </Pressable>
  )
}

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

function formatNotificationTime(dateStr: string, now: Date): string {
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return ''
  const diffMin = Math.floor((now.getTime() - date.getTime()) / 60000)
  if (isSameCalendarDay(date, now)) {
    if (diffMin < 1) return 'Just now'
    if (diffMin < 60) return `${diffMin} min`
    return date.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit', hour12: true })
  }
  const diffDays = Math.floor((now.getTime() - date.getTime()) / (24 * 60 * 60 * 1000))
  if (diffDays < 7) {
    return date.toLocaleDateString('en-AU', { weekday: 'short' })
  }
  return date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })
}

export function NotificationsScreen({ navigation }: any) {
  const styles = useStyles()
  const { colors } = useTheme()
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [accepting, setAccepting] = useState<string | null>(null)
  const [accepted, setAccepted] = useState<Set<string>>(() => new Set())

  const fetchNotifications = useCallback(async () => {
    try {
      setError(null)
      const res = await api.get('/notifications')
      setNotifications(res.data?.notifications ?? [])
    } catch (err: any) {
      setError(err?.message || err?.response?.data?.error?.message || 'Failed to load notifications.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchNotifications()
  }, [fetchNotifications])

  const markRead = useCallback(async (id: string) => {
    try {
      await api.patch(`/notifications/${id}/read`)
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)))
    } catch {
      // Non-critical
    }
  }, [])

  const markAllRead = useCallback(async () => {
    try {
      await api.patch('/notifications/read-all')
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
    } catch {
      // Non-critical
    }
  }, [])

  const openTarget = useCallback(
    (target: NotificationTarget) => {
      if (!target) return
      if (target.kind === 'job') {
        navigation.navigate('Jobs', { screen: 'JobDetail', initial: false, params: { jobId: target.jobId } })
      } else {
        navigation.navigate('Profile', { screen: 'Documents', initial: false })
      }
    },
    [navigation],
  )

  const openItem = useCallback(
    (item: Notification) => {
      if (!item.isRead) markRead(item.id)
      openTarget(notificationTarget(item))
    },
    [markRead, openTarget],
  )

  /** Confirms the DRAFT job Core made from a call (PATCH /jobs/:id/status → UPCOMING). */
  const acceptJob = useCallback(
    async (item: Notification, jobId: string) => {
      setAccepting(item.id)
      try {
        const res = (await api.patch(`/jobs/${jobId}/status`, { status: 'UPCOMING' })) as any
        if (res?.success === false) throw new Error(res?.error?.message || 'The job could not be accepted.')
        setAccepted((prev) => new Set(prev).add(item.id))
        if (!item.isRead) markRead(item.id)
      } catch (err: any) {
        Alert.alert(
          'Could not accept job',
          err?.code === 'INVALID_JOB_TRANSITION'
            ? 'This job is no longer waiting to be accepted. Open it to see where it is up to.'
            : err?.message || 'Please try again.',
        )
      } finally {
        setAccepting(null)
      }
    },
    [markRead],
  )

  const renderActions = (item: Notification) => {
    const target = notificationTarget(item)
    if (!target) return undefined
    if (target.kind === 'documents') {
      return <InlineAction label="Renew now" tone="warning" flush onPress={() => openItem(item)} />
    }
    const canAccept = JOB_REQUEST_TYPES.has(item.type)
    return (
      <>
        {canAccept && accepted.has(item.id) ? (
          <StatusText label="Accepted" tone="positive" emphasis="quiet" style={styles.accepted} />
        ) : canAccept ? (
          <Button
            label="Accept"
            accessibilityLabel="Accept job"
            size="sm"
            fullWidth={false}
            loading={accepting === item.id}
            onPress={() => acceptJob(item, target.jobId)}
          />
        ) : null}
        <InlineAction label="View details" flush={!canAccept} onPress={() => openItem(item)} />
      </>
    )
  }

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    fetchNotifications()
  }, [fetchNotifications])

  const unreadCount = notifications.filter((n) => !n.isRead).length

  const { todayItems, earlierItems } = useMemo(() => {
    const now = new Date()
    const today: Notification[] = []
    const earlier: Notification[] = []
    for (const item of notifications) {
      const created = new Date(item.createdAt)
      if (!Number.isNaN(created.getTime()) && isSameCalendarDay(created, now)) {
        today.push(item)
      } else {
        earlier.push(item)
      }
    }
    return { todayItems: today, earlierItems: earlier }
  }, [notifications])

  const header = (
    <NavHeader
      title="Inbox"
      divider={false}
      onLeadingPress={() => navigation.goBack()}
      actionLabel={unreadCount > 0 ? 'Mark all read' : undefined}
      onActionPress={markAllRead}
    />
  )

  if (loading) {
    return (
      <Screen scroll={false} header={header}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      </Screen>
    )
  }

  const now = new Date()

  const renderSection = (label: string, items: Notification[], isFirst: boolean) => {
    if (items.length === 0) return null
    return (
      <View style={isFirst ? styles.firstSection : styles.section}>
        <SectionLabel label={label} style={styles.sectionLabel} />
        <View style={styles.sectionList}>
          {items.map((item, idx) => {
            const time = formatNotificationTime(item.createdAt, now)
            const a11yLabel = `${!item.isRead ? 'Unread. ' : ''}${item.title}. ${item.body} ${time}`.trim()
            const target = notificationTarget(item)
            const actions = renderActions(item)
            return (
              <Pressable
                key={item.id}
                // With inline actions the row is read as text and each action is its own
                // button; a focusable row would hide them from screen readers.
                accessible={!actions}
                accessibilityRole={actions ? undefined : 'button'}
                accessibilityLabel={actions ? undefined : a11yLabel}
                accessibilityHint={
                  actions
                    ? undefined
                    : target
                      ? target.kind === 'job' ? 'Opens the job' : 'Opens documents'
                      : !item.isRead ? 'Marks notification as read' : undefined
                }
                onPress={() => openItem(item)}
                style={({ pressed }) => [pressed && styles.pressed]}
              >
                <InboxItem
                  title={item.title}
                  body={item.body}
                  time={time}
                  unread={!item.isRead}
                  actions={actions}
                  divider={idx < items.length - 1}
                />
              </Pressable>
            )
          })}
        </View>
      </View>
    )
  }

  return (
    <Screen
      header={header}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
      }
    >
      {error ? (
        <View style={styles.bannerWrap}>
          <Banner tone="danger" title={error} />
        </View>
      ) : null}

      {notifications.length === 0 ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="bell"
            title="You're all caught up"
            message="Job updates, payments, and reminders show up here."
          />
        </View>
      ) : (
        <>
          {renderSection('Today', todayItems, true)}
          {renderSection('Earlier', earlierItems, todayItems.length === 0)}
        </>
      )}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bannerWrap: {
    marginTop: t.space.sm,
  },
  emptyWrap: {
    paddingTop: t.space.xxl,
  },
  firstSection: {
    marginTop: t.space.m,
  },
  section: {
    marginTop: t.space.s,
  },
  sectionLabel: {
    marginBottom: t.space.s,
  },
  sectionList: {
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
  },
  pressed: {
    opacity: 0.7,
  },
  // Board .b2: 44px text action with 12px side padding.
  inlineAction: {
    minHeight: t.size.touch,
    justifyContent: 'center',
    paddingHorizontal: t.space.sm,
  },
  flush: {
    paddingHorizontal: 0,
  },
  accepted: {
    minHeight: t.size.touch,
    paddingHorizontal: t.space.sm,
  },
}))
