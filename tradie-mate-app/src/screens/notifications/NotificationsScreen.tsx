import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, View } from 'react-native'
import {
  Banner,
  EmptyState,
  InboxItem,
  NavHeader,
  Screen,
  SectionLabel,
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
  data?: Record<string, unknown>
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
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={a11yLabel}
                accessibilityHint={!item.isRead ? 'Marks notification as read' : undefined}
                onPress={() => {
                  if (!item.isRead) {
                    markRead(item.id)
                  }
                }}
                style={({ pressed }) => [pressed && styles.pressed]}
              >
                <InboxItem
                  title={item.title}
                  body={item.body}
                  time={time}
                  unread={!item.isRead}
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
}))
