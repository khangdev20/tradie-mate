import React, { useState, useEffect, useRef } from 'react'
import {
  AccessibilityInfo,
  View,
  ScrollView,
  Linking,
  RefreshControl,
  ActivityIndicator,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  useTheme,
  makeStyles,
  Screen,
  Banner,
  StatStrip,
  Card,
  Button,
  ListRow,
  SectionLabel,
  StatusDot,
  StatusText,
  IconButton,
  AppText,
  Fab,
} from '@tradiemate/ui-native'
import { SyncIndicator } from '../../components/shared/SyncIndicator'
import { ActionSheet } from '../../components/shared/ActionSheet'
import { format, isToday } from 'date-fns'
import api from '../../services/apiService'
import { formatNextUp } from '../../utils/when'
import { useNetworkState } from '../../hooks/useNetworkState'
import { useAuthStore } from '../../store/auth.store'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { statusLabel } from '../../utils/statusLabel'

const DONE_STATUSES = ['COMPLETED', 'INVOICED', 'CANCELLED']

function formatQueueAction(action: string): { title: string; subtitle: string } {
  switch (action) {
    case 'RECORD_CASH_PAYMENT':
      return { title: 'Cash payment', subtitle: 'Saved on this phone' }
    case 'SAVE_SIGNATURE':
      return { title: 'Customer signature', subtitle: 'Saved on this phone' }
    case 'CREATE_INVOICE':
      return { title: 'Draft invoice', subtitle: 'Saved on this phone' }
    case 'CREATE_JOB':
      return { title: 'New job', subtitle: 'Queued to upload' }
    case 'UPDATE_STATUS':
      return { title: 'Job status update', subtitle: 'Queued to upload' }
    default:
      return { title: 'Pending change', subtitle: 'Saved on this phone' }
  }
}

interface DashboardStats {
  jobs_today: number
  pending_invoices: number
  estimated_revenue_today_cents: number
  next_job: {
    id: string
    title: string
    address: string
    status: string
    scheduledAt: string
    customerPhone?: string
    customerName?: string
  } | null
}

export function DashboardScreen({ navigation }: any) {
  const today = new Date()
  const { colors } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { status: networkStatus } = useNetworkState()
  const { firstName } = useAuthStore()

  const getGreeting = () => {
    const hour = today.getHours()
    const name = firstName ? `, ${firstName}` : ''
    if (hour < 12) return `Good morning${name}`
    if (hour < 17) return `Good afternoon${name}`
    return `Good evening${name}`
  }
  const { queue } = useOfflineQueue()
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [stats, setStats] = useState<DashboardStats>({
    jobs_today: 0,
    pending_invoices: 0,
    estimated_revenue_today_cents: 0,
    next_job: null,
  })
  const [unreadCount, setUnreadCount] = useState(0)
  const [laterJobs, setLaterJobs] = useState<any[]>([])
  const [creating, setCreating] = useState(false)
  const createButton = useRef<View>(null)

  const loadData = async () => {
    try {
      setLoading(true)
      // Fetch stats
      const statsRes = await api.get('/tradies/dashboard') as any
      if (statsRes && statsRes.success) {
        setStats(statsRes.data)
      }

      // Fetch jobs for today
      const jobsRes = await api.get('/jobs', { params: { limit: 10 } }) as any
      if (jobsRes && jobsRes.success) {
        const allJobs = jobsRes.data.jobs || []
        // Later Today = what is still to do today, other than the next job
        const nextJobId = statsRes.data?.next_job?.id
        const filtered = allJobs.filter(
          (job: any) =>
            job.id !== nextJobId &&
            !DONE_STATUSES.includes(job.status) &&
            !!job.scheduledAt &&
            isToday(new Date(job.scheduledAt)),
        )
        setLaterJobs(filtered)
      }

      // Unread notification count for the header bell (non-critical)
      try {
        const notifRes = await api.get('/notifications') as any
        const list = notifRes?.data?.notifications ?? notifRes?.data?.data?.notifications ?? []
        setUnreadCount(list.filter((n: any) => !n.isRead).length)
      } catch {
        // Bell still works without a count
      }
    } catch (error) {
      console.warn('Failed to load dashboard data:', error)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const onRefresh = () => {
    setRefreshing(true)
    loadData()
  }

  const formatCentsToAUD = (cents: number) => {
    return new Intl.NumberFormat('en-AU', {
      style: 'currency',
      currency: 'AUD',
      minimumFractionDigits: 0,
    }).format(cents / 100)
  }

  const startJob = (screen: 'QuickJob' | 'NewJob') => {
    setCreating(false)
    navigation.navigate('Jobs', { screen, initial: false })
  }

  const closeSheet = () => {
    setCreating(false)
    // Give the modal time to leave before moving the screen reader back.
    setTimeout(() => {
      if (createButton.current) AccessibilityInfo.sendAccessibilityEvent(createButton.current, 'focus')
    }, 300)
  }

  const getStatusTone = (status: string) => {
    switch (status) {
      case 'COMPLETED': return 'positive'
      case 'COMMUTING': return 'neutral'
      case 'IN_PROGRESS': return 'positive'
      case 'PENDING': return 'warning'
      case 'CANCELLED': return 'danger'
      default: return 'neutral'
    }
  }

  return (
    <Screen padded={false} insetTop={false}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 16 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <AppText variant="label" tone="muted" style={styles.date}>{format(today, 'EEEE, d MMMM')}</AppText>
          <View style={styles.headerActions}>
            <IconButton
              icon="calendar"
              accessibilityLabel="Calendar"
              onPress={() => navigation.navigate('Calendar')}
            />
            <View>
              <IconButton
                icon="bell"
                accessibilityLabel={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
                onPress={() => navigation.navigate('Notifications')}
              />
              {unreadCount > 0 ? <View style={styles.unreadDot} pointerEvents="none" /> : null}
            </View>
            <SyncIndicator
              status={networkStatus}
              queuedCount={queue.length}
              onPress={() => navigation.navigate('Profile', { screen: 'SyncHealth', initial: false })}
            />
          </View>
        </View>
        <AppText variant="title" style={styles.greeting}>{getGreeting()}</AppText>

        {networkStatus === 'offline' ? (
          <View style={styles.offlineBanner}>
            <Banner
              tone="warning"
              title="You're offline"
              message={
                queue.length > 0
                  ? `Your jobs and invoices still work. ${queue.length} ${queue.length === 1 ? 'change' : 'changes'} will sync when you're back in range.`
                  : "Your jobs and invoices still work. Changes will sync when you're back in range."
              }
              onPress={() => navigation.navigate('Profile', { screen: 'SyncHealth', initial: false })}
            />
          </View>
        ) : null}

        {loading && !refreshing ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.accent} />
          </View>
        ) : (
          <>
            {/* Stats Row */}
            <StatStrip
              style={styles.stats}
              items={[
                { value: String(stats.jobs_today), label: 'Jobs Today' },
                { value: String(stats.pending_invoices), label: 'Pending Invoices' },
                { value: formatCentsToAUD(stats.estimated_revenue_today_cents), label: 'Est. Revenue' },
              ]}
            />

            {/* Next Job Card */}
            <SectionLabel label="Next Up" style={styles.sectionHeader} />

            {stats.next_job ? (
              <Card
                tone="fill"
                padding="lg"
                style={styles.nextJobCard}
                onPress={() => navigation.navigate('Jobs', { screen: 'JobDetail', initial: false, params: { jobId: stats.next_job?.id } })}
                accessibilityLabel={`Next job ${stats.next_job.title}, ${formatNextUp(new Date(stats.next_job.scheduledAt))}`}
              >
                <View style={styles.cardHeaderRow}>
                  <AppText variant="bodyStrong" tone="accent">
                    {formatNextUp(new Date(stats.next_job.scheduledAt))}
                  </AppText>
                  <StatusText label={statusLabel(stats.next_job.status)} tone={getStatusTone(stats.next_job.status)} size="sm" />
                </View>
                <AppText variant="navTitle" style={styles.jobTitle}>{stats.next_job.title}</AppText>
                <AppText variant="label" tone="muted" style={styles.customerName}>
                  {stats.next_job.customerName || 'Customer'} · {stats.next_job.address}
                </AppText>

                <View style={styles.cardActions}>
                  <Button
                    label="Call"
                    icon="phone"
                    variant="secondary"
                    size="md"
                    style={styles.actionButton}
                    onPress={() => {
                      if (stats.next_job?.customerPhone) {
                        Linking.openURL(`tel:${stats.next_job.customerPhone}`)
                      }
                    }}
                  />
                  <Button
                    label="Navigate"
                    icon="navigate"
                    variant="primary"
                    size="md"
                    style={styles.actionButton}
                    onPress={() => {
                      if (stats.next_job?.address) {
                        Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(stats.next_job.address)}`)
                      }
                    }}
                  />
                </View>
              </Card>
            ) : (
              <Card tone="fill" padding="lg" style={styles.noJobCard}>
                <AppText tone="muted" align="center">Add today's first job</AppText>
                <Button
                  label="Quick Job →"
                  variant="text"
                  size="sm"
                  style={styles.quickJobLink}
                  onPress={() => navigation.navigate('Jobs', { screen: 'QuickJob', initial: false })}
                />
              </Card>
            )}

            {/* Later Jobs */}
            <SectionLabel label="Later Today" style={styles.sectionHeader} />

            {laterJobs.length > 0 ? (
              laterJobs.map((job, i) => (
                <ListRow
                  key={job.id}
                  size="lg"
                  divider={i < laterJobs.length - 1}
                  leading={
                    <View style={styles.laterJobTime}>
                      <AppText variant="bodyStrong">
                        {format(new Date(job.scheduledAt), 'HH:mm')}
                      </AppText>
                    </View>
                  }
                  title={job.title}
                  subtitle={`${job.customerName || 'Customer'} · ${job.address}`}
                  trailing={<StatusText label={statusLabel(job.status)} tone={getStatusTone(job.status)} size="sm" />}
                  chevron
                  onPress={() => navigation.navigate('Jobs', { screen: 'JobDetail', initial: false, params: { jobId: job.id } })}
                />
              ))
            ) : (
              <Card tone="fill" padding="lg" style={styles.noJobCard}>
                <AppText tone="muted" align="center">No other jobs scheduled for today</AppText>
              </Card>
            )}

            {queue.length > 0 ? (
              <View style={styles.waitingSection}>
                <SectionLabel label="Waiting to sync" style={styles.sectionHeader} />
                {queue.slice(0, 3).map((item, idx) => {
                  const info = formatQueueAction(item.action)
                  return (
                    <ListRow
                      key={item.id ?? `${item.action}-${idx}`}
                      leading={<StatusDot tone="warning" />}
                      title={info.title}
                      subtitle={info.subtitle}
                      divider={idx < Math.min(queue.length, 3) - 1}
                      onPress={() => navigation.navigate('Profile', { screen: 'SyncHealth', initial: false })}
                    />
                  )
                })}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      <Fab
        ref={createButton}
        accessibilityLabel="Create job"
        expanded={creating}
        onPress={() => setCreating(true)}
      />
      <ActionSheet
        visible={creating}
        title="Create job"
        options={[
          { label: 'Quick job', onPress: () => startJob('QuickJob') },
          { label: 'New job', onPress: () => startJob('NewJob') },
        ]}
        onClose={closeSheet}
      />
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  scrollContent: {
    padding: t.size.screenPadding,
    // Keeps the last row clear of the create button.
    paddingBottom: t.size.fab + t.space.ml * 2,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: t.space.s,
    marginBottom: t.space.sm,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.xs,
  },
  unreadDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: t.colors.accent,
  },
  date: {
    flexShrink: 1,
  },
  greeting: {
    marginBottom: t.space.l,
  },
  offlineBanner: {
    marginBottom: t.space.m,
  },
  waitingSection: {
    marginTop: t.space.sm,
  },
  loadingContainer: {
    height: 300,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stats: {
    marginBottom: t.space.xl,
  },
  sectionHeader: {
    marginBottom: t.space.m,
    marginTop: t.space.sm,
  },
  nextJobCard: {
    marginBottom: t.space.xl,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: t.space.s,
  },
  jobTitle: {
    marginBottom: t.space.xs,
  },
  customerName: {
    marginBottom: t.space.l,
  },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: t.space.s,
  },
  actionButton: {
    flex: 0.48,
  },
  noJobCard: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: t.space.xl,
  },
  quickJobLink: {
    marginTop: t.space.sm,
    alignSelf: 'center',
  },
  laterJobTime: {
    width: 60,
  },
}))