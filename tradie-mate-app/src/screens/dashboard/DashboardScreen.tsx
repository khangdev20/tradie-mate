import React, { useState, useEffect, useRef } from 'react'
import {
  AccessibilityInfo,
  View,
  ScrollView,
  Linking,
  Pressable,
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
  type StatusTone,
  IconButton,
  AppText,
  Fab,
} from '@tradiemate/ui-native'
import { ActionSheet } from '../../components/shared/ActionSheet'
import { addDays, format, isSameDay, isToday } from 'date-fns'
import api from '../../services/apiService'
import { formatClock, formatDuration } from '../../utils/when'
import { useNetworkState } from '../../hooks/useNetworkState'
import { useAuthStore } from '../../store/auth.store'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { devSample } from '../../sample/devSample'
import { SAMPLE_NEXT_JOB_TRAVEL_MIN } from '../../sample/jobs'
import { jobSubtitle } from '../jobs/JobListScreen'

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
    suburb?: string | null
    status: string
    scheduledAt: string
    estimatedDurationMin?: number | null
    customerPhone?: string | null
    customerName?: string | null
  } | null
}

const EMPTY_STATS: DashboardStats = {
  jobs_today: 0,
  pending_invoices: 0,
  estimated_revenue_today_cents: 0,
  next_job: null,
}

/** Main.dc.html shows the day only when the next job is not today. */
function nextJobDay(date: Date, now: Date): string | null {
  if (isSameDay(date, now)) return null
  if (isSameDay(date, addDays(now, 1))) return 'Tomorrow'
  return format(date, 'EEE d MMM')
}

/** Header sync state as a dot plus words (Main.dc.html "● Online"). */
function syncState(status: 'online' | 'syncing' | 'offline', queued: number): { label: string; tone: StatusTone } {
  if (status === 'syncing') return { label: 'Syncing', tone: 'warning' }
  if (status === 'offline') return { label: queued > 0 ? `Offline · ${queued} queued` : 'Offline', tone: 'warning' }
  return queued > 0 ? { label: `${queued} queued`, tone: 'warning' } : { label: 'Online', tone: 'positive' }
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
  const [stats, setStats] = useState<DashboardStats>(EMPTY_STATS)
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
        setStats({ ...EMPTY_STATS, ...statsRes.data })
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

  const nextJob = stats.next_job
  const nextAt = nextJob?.scheduledAt ? new Date(nextJob.scheduledAt) : null
  const [nextClock, nextMeridiem] = nextAt ? formatClock(nextAt).split(' ') : ['', '']
  const nextDay = nextAt ? nextJobDay(nextAt, today) : null
  // No API gives the drive time before the commute starts: dev builds show the board's sample.
  const travelMin = nextJob ? devSample(SAMPLE_NEXT_JOB_TRAVEL_MIN) : undefined
  const nextMeta = nextJob
    ? [
        nextJob.customerName,
        travelMin !== undefined ? `${travelMin} min away` : null,
        nextJob.estimatedDurationMin ? `${formatDuration(nextJob.estimatedDurationMin)} job` : null,
      ].filter(Boolean).join(' · ')
    : ''
  const callName = nextJob?.customerName?.trim().split(/\s+/)[0]
  const sync = syncState(networkStatus, queue.length)

  return (
    <Screen padded={false} insetTop={false}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 8 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <AppText variant="label" tone="muted" style={styles.date}>{format(today, 'EEEE d MMMM')}</AppText>
          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Sync status: ${sync.label}`}
              onPress={() => navigation.navigate('Profile', { screen: 'SyncHealth', initial: false })}
              style={({ pressed }) => [styles.syncStatus, pressed && styles.pressed]}
            >
              <StatusText label={sync.label} tone={sync.tone} emphasis="quiet" size="sm" />
            </Pressable>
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
          </View>
        </View>
        <AppText variant="title" accessibilityRole="header" style={styles.greeting}>{getGreeting()}</AppText>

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
                { value: String(stats.jobs_today), label: 'Jobs' },
                { value: String(stats.pending_invoices), label: 'To invoice' },
                { value: formatCentsToAUD(stats.estimated_revenue_today_cents), label: 'Expected' },
              ]}
            />

            {/* Next Job Card */}
            {nextJob && nextAt ? (
              <Card tone="fill" padding="lg" style={[styles.nextJobCard, styles.nextJobPad]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={[
                    `Next job ${nextJob.title}`,
                    nextDay ? `${nextDay} ${formatClock(nextAt)}` : formatClock(nextAt),
                    nextJob.address,
                    nextMeta,
                  ].filter(Boolean).join(', ')}
                  accessibilityHint="Opens the job"
                  onPress={() => navigation.navigate('Jobs', { screen: 'JobDetail', initial: false, params: { jobId: nextJob.id } })}
                  style={({ pressed }) => pressed && styles.pressed}
                >
                  <AppText variant="label" tone="muted">
                    {nextDay ? `Next job · ${nextDay}` : 'Next job'}
                  </AppText>
                  <AppText variant="hero" style={styles.heroTime}>
                    {nextClock}{' '}
                    <AppText variant="headline" tone="muted">{nextMeridiem}</AppText>
                  </AppText>
                  <AppText variant="headline" style={styles.jobTitle}>{nextJob.title}</AppText>
                  {nextJob.address ? (
                    <AppText variant="bodySm" tone="muted" style={styles.jobAddress}>{nextJob.address}</AppText>
                  ) : null}
                  {nextMeta ? <AppText variant="bodySm" tone="muted">{nextMeta}</AppText> : null}
                </Pressable>

                <Button
                  label="Navigate"
                  icon="navigate"
                  variant="primary"
                  size="md"
                  style={styles.navigateButton}
                  disabled={!nextJob.address}
                  onPress={() => {
                    if (nextJob.address) {
                      Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(nextJob.address)}`)
                    }
                  }}
                />
                {nextJob.customerPhone ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Call ${nextJob.customerName || 'customer'}`}
                    onPress={() => Linking.openURL(`tel:${nextJob.customerPhone}`)}
                    style={({ pressed }) => [styles.callButton, pressed && styles.pressed]}
                  >
                    <AppText variant="bodySm" weight="500">{callName ? `Call ${callName}` : 'Call customer'}</AppText>
                  </Pressable>
                ) : null}
              </Card>
            ) : (
              <Card tone="fill" padding="lg" style={[styles.nextJobCard, styles.nextJobPad]}>
                <AppText variant="label" tone="muted">Next job</AppText>
                <View style={styles.noJobBody}>
                  <AppText tone="muted" align="center">Add today's first job</AppText>
                  <Button
                    label="Quick Job →"
                    variant="text"
                    size="sm"
                    style={styles.quickJobLink}
                    onPress={() => navigation.navigate('Jobs', { screen: 'QuickJob', initial: false })}
                  />
                </View>
              </Card>
            )}

            {/* Later Jobs */}
            <SectionLabel label="Later today" />

            {laterJobs.length > 0 ? (
              laterJobs.map((job, i) => (
                <ListRow
                  key={job.id}
                  divider={i < laterJobs.length - 1}
                  leading={
                    <View style={styles.laterJobTime}>
                      <AppText variant="bodySm" tone="muted" numberOfLines={1}>
                        {formatClock(new Date(job.scheduledAt))}
                      </AppText>
                    </View>
                  }
                  title={job.title}
                  subtitle={jobSubtitle(job) || undefined}
                  onPress={() => navigation.navigate('Jobs', { screen: 'JobDetail', initial: false, params: { jobId: job.id } })}
                />
              ))
            ) : (
              <Card tone="fill" padding="lg" style={[styles.noJobCard, styles.laterEmpty]}>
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
    // Main.dc.html: the 44px buttons overhang the 28px header row by 8px top and bottom.
    marginVertical: -t.space.s,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  syncStatus: {
    minHeight: t.size.touch,
    justifyContent: 'center',
    paddingHorizontal: t.space.xs,
  },
  unreadDot: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: t.colors.accent,
  },
  date: {
    flexShrink: 1,
  },
  greeting: {
    marginTop: 6,
  },
  offlineBanner: {
    marginTop: t.space.m,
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
    marginTop: t.space.m,
  },
  sectionHeader: {
    marginBottom: t.space.m,
    marginTop: t.space.sm,
  },
  nextJobCard: {
    marginTop: t.space.ml,
    marginBottom: t.space.m,
  },
  // Main.dc.html: 20px top, 24px sides, 16px bottom.
  nextJobPad: {
    paddingTop: t.space.ml,
    paddingBottom: t.space.m,
  },
  heroTime: {
    marginTop: t.space.xs,
  },
  jobTitle: {
    marginTop: t.space.m,
  },
  jobAddress: {
    marginTop: t.space.xs,
  },
  navigateButton: {
    marginTop: t.space.m,
  },
  callButton: {
    alignSelf: 'center',
    minHeight: t.size.touch,
    justifyContent: 'center',
    paddingHorizontal: t.space.m,
    marginTop: t.space.xs,
  },
  pressed: {
    opacity: 0.7,
  },
  noJobBody: {
    alignItems: 'center',
    marginTop: t.space.sm,
  },
  noJobCard: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: t.space.xl,
  },
  laterEmpty: {
    marginTop: t.space.sm,
  },
  quickJobLink: {
    marginTop: t.space.sm,
    alignSelf: 'center',
  },
  laterJobTime: {
    width: 72,
  },
}))
