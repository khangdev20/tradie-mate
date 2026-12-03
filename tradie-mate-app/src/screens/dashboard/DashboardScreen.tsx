import React, { useState, useEffect } from 'react'
import {
  View,
  ScrollView,
  TouchableOpacity,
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
  StatusText,
  IconButton,
  AppText,
  Icon,
} from '@tradiemate/ui-native'
import { SyncIndicator } from '../../components/shared/SyncIndicator'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import { format } from 'date-fns'
import api from '../../services/apiService'
import { useNetworkState } from '../../hooks/useNetworkState'
import { useAuthStore } from '../../store/auth.store'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'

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
        // Filter next job from list if present, list others as later jobs
        const nextJobId = statsRes.data?.next_job?.id
        const filtered = allJobs.filter((job: any) => job.id !== nextJobId)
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
      {/* Offline Alert Banner */}
      {networkStatus === 'offline' && (
        <Banner
          layout="strip"
          tone="warning"
          icon="wifiOff"
          title="Working Offline — Changes will sync when signal returns"
        />
      )}

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 16 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <AppText variant="title">{getGreeting()}</AppText>
            <AppText variant="label" tone="muted" style={styles.date}>{format(today, 'EEEE, d MMMM')}</AppText>
          </View>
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
              onPress={() => navigation.navigate('Profile', { screen: 'SyncHealth' })}
            />
          </View>
        </View>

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
                tone="surface"
                padding="lg"
                style={styles.nextJobCard}
                onPress={() => navigation.navigate('Jobs', { screen: 'JobDetail', params: { jobId: stats.next_job?.id } })}
                accessibilityLabel={`Next job ${stats.next_job.title}`}
              >
                <View style={styles.cardHeaderRow}>
                  <AppText variant="bodyStrong" tone="accent">
                    {format(new Date(stats.next_job.scheduledAt), 'HH:mm')}
                  </AppText>
                  <StatusText label={stats.next_job.status} tone={getStatusTone(stats.next_job.status)} size="sm" />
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
                  onPress={() => navigation.navigate('Jobs', { screen: 'QuickJob' })}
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
                  trailing={<StatusText label={job.status} tone={getStatusTone(job.status)} size="sm" />}
                  chevron
                  onPress={() => navigation.navigate('Jobs', { screen: 'JobDetail', params: { jobId: job.id } })}
                />
              ))
            ) : (
              <Card tone="fill" padding="lg" style={styles.noJobCard}>
                <AppText tone="muted" align="center">No other jobs scheduled for today</AppText>
              </Card>
            )}
          </>
        )}
      </ScrollView>

      {/* FAB Row */}
      <View style={styles.fabRow}>
        <TouchableOpacity
          style={styles.fab}
          onPress={() => navigation.navigate('Jobs', { screen: 'QuickJob' })}
          accessibilityRole="button"
          accessibilityLabel="Quick Job"
        >
          <MaterialCommunityIcons name="lightning-bolt" size={24} color={colors.onAccent} />
          <AppText variant="bodySm" weight="500" tone="onAccent" style={styles.fabText}>Quick Job</AppText>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.fab, styles.fabSecondary]}
          onPress={() => navigation.navigate('Jobs', { screen: 'NewJob' })}
          accessibilityRole="button"
          accessibilityLabel="New Job"
        >
          <Icon name="plus" size={24} color={colors.accentText} />
          <AppText variant="bodySm" weight="500" tone="accent" style={styles.fabText}>New Job</AppText>
        </TouchableOpacity>
      </View>

      <View style={styles.fabRowSecondary}>
        <TouchableOpacity
          style={styles.fabTertiary}
          onPress={() => navigation.navigate('Profile', { screen: 'Documents' })}
          accessibilityRole="button"
          accessibilityLabel="Scan Invoice"
        >
          <MaterialCommunityIcons name="camera-document" size={20} color={colors.accentText} />
          <AppText variant="caption" weight="500" tone="accent" style={styles.fabText}>Scan Invoice</AppText>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.fabTertiary}
          onPress={() => navigation.navigate('Profile', { screen: 'SyncHealth' })}
          accessibilityRole="button"
          accessibilityLabel="Offline Mode"
        >
          <MaterialCommunityIcons name="cloud-sync" size={20} color={colors.accentText} />
          <AppText variant="caption" weight="500" tone="accent" style={styles.fabText}>Offline Mode</AppText>
        </TouchableOpacity>
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  scrollContent: {
    padding: t.size.screenPadding,
    paddingBottom: 120,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: t.space.xl,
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
    marginTop: t.space.xs,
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
  fabRow: {
    position: 'absolute',
    bottom: t.space.l,
    left: t.size.screenPadding,
    right: t.size.screenPadding,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  fab: {
    flex: 0.48,
    height: 56,
    backgroundColor: t.colors.accent,
    borderRadius: t.radius.pill,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fabSecondary: {
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.hairline,
  },
  fabText: {
    marginLeft: t.space.xs,
  },
  fabRowSecondary: {
    position: 'absolute',
    bottom: 88,
    left: t.size.screenPadding,
    right: t.size.screenPadding,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  fabTertiary: {
    flex: 0.48,
    height: 44,
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.pill,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: t.colors.hairline,
  },
}))