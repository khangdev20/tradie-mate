import React, { useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import { format, isPast, isToday, isTomorrow } from 'date-fns'
import {
  AppText,
  EmptyState,
  Fab,
  IconButton,
  LargeTitle,
  ListRow,
  SearchField,
  SectionLabel,
  SegmentedControl,
  StatusText,
  makeStyles,
  useTheme,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { getLocalJobs, saveLocalJobs } from '../../offline/repositories/jobRepository'
import { statusLabel } from '../../utils/statusLabel'

type JobTab = 'upcoming' | 'done' | 'all'

const DONE_STATUSES = new Set(['COMPLETED', 'INVOICED', 'CANCELLED'])

const JOB_SEGMENTS: Array<{ value: JobTab; label: string }> = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'done', label: 'Done' },
  { value: 'all', label: 'All' },
]

function formatDuration(minutes?: number | null): string | null {
  if (!minutes || minutes <= 0) return null
  if (minutes < 60) return `${minutes} min`
  const hrs = Math.floor(minutes / 60)
  const rem = minutes % 60
  return rem > 0 ? `${hrs} hr ${rem} min` : `${hrs} hr`
}

export function JobListScreen({ navigation }: any) {
  const { colors } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [jobs, setJobs] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [tab, setTab] = useState<JobTab>('upcoming')
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const { queue } = useOfflineQueue()

  const loadJobs = async () => {
    try {
      setLoading(true)
      const res = (await api.get('/jobs')) as any
      if (res && res.success) {
        const remoteJobs = res.data.jobs || []
        setJobs(remoteJobs)
        await saveLocalJobs(
          remoteJobs.map((job: any) => ({
            id: job.id,
            title: job.title,
            status: job.status,
            description: job.description,
            address: job.address,
            customerName: job.customerName,
            scheduledAt: job.scheduledAt,
            photos: job.photos,
            notes: job.notes,
          })),
        )
      }
    } catch (error) {
      console.warn('Failed to load jobs from API, using local cache:', error)
      const localJobs = await getLocalJobs()
      setJobs(localJobs)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadJobs()
  }, [])

  const onRefresh = () => {
    setRefreshing(true)
    loadJobs()
  }

  const isJobUnsynced = (jobId: string) =>
    queue.some((item) => item.action === 'UPDATE_STATUS' && item.payload.jobId === jobId)

  const getStatusTone = (status: string) => {
    switch (status) {
      case 'COMPLETED':
      case 'IN_PROGRESS':
        return 'positive'
      case 'COMMUTING':
        return 'neutral'
      case 'UPCOMING':
      case 'PENDING':
        return 'warning'
      case 'CANCELLED':
        return 'danger'
      default:
        return 'neutral'
    }
  }

  const filteredJobs = jobs.filter((job) => {
    const isDone = DONE_STATUSES.has(job.status)
    const matchesTab = tab === 'all' || (tab === 'done' ? isDone : !isDone)
    const q = search.trim().toLowerCase()
    const matchesSearch =
      !q ||
      job.title?.toLowerCase().includes(q) ||
      job.customerName?.toLowerCase().includes(q) ||
      job.address?.toLowerCase().includes(q)
    return matchesTab && matchesSearch
  })

  const firstUpcomingId =
    tab === 'upcoming'
      ? filteredJobs.find((j) => !DONE_STATUSES.has(j.status))?.id
      : undefined

  const groupJobs = (jobList: any[]) => {
    const groups: { [key: string]: any[] } = {
      Today: [],
      Tomorrow: [],
      Upcoming: [],
      Earlier: [],
    }

    jobList.forEach((job) => {
      const scheduledDate = new Date(job.scheduledAt)
      if (isToday(scheduledDate)) {
        groups.Today.push(job)
      } else if (isTomorrow(scheduledDate)) {
        groups.Tomorrow.push(job)
      } else if (isPast(scheduledDate)) {
        groups.Earlier.push(job)
      } else {
        groups.Upcoming.push(job)
      }
    })

    return [
      { title: 'Today', data: groups.Today },
      { title: 'Tomorrow', data: groups.Tomorrow },
      { title: 'Upcoming', data: groups.Upcoming },
      { title: 'Earlier', data: groups.Earlier },
    ].filter((g) => g.data.length > 0)
  }

  const jobSections = groupJobs(filteredJobs)

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.headerPad}>
        <LargeTitle
          title="Jobs"
          right={
            <IconButton
              icon={searchOpen ? 'close' : 'search'}
              accessibilityLabel={searchOpen ? 'Close search' : 'Search jobs'}
              onPress={() => {
                setSearchOpen((prev) => {
                  if (prev) setSearch('')
                  return !prev
                })
              }}
            />
          }
        />
      </View>

      {searchOpen ? (
        <View style={styles.searchBar}>
          <SearchField
            accessibilityLabel="Search jobs"
            placeholder="Search client, job title, or address..."
            value={search}
            onChangeText={setSearch}
            autoFocus
          />
        </View>
      ) : null}

      <View style={styles.segmentWrap}>
        <SegmentedControl
          accessibilityLabel="Filter jobs"
          options={JOB_SEGMENTS}
          value={tab}
          onChange={setTab}
        />
      </View>

      {loading && !refreshing ? (
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : jobSections.length === 0 ? (
        <EmptyState
          title="No jobs found"
          message={
            search || tab !== 'upcoming'
              ? 'Try another filter or search term.'
              : 'Get started by adding your first job today.'
          }
          icon="briefcase"
          actionLabel={search ? undefined : 'Add First Job'}
          onActionPress={search ? undefined : () => navigation.navigate('NewJob')}
        />
      ) : (
        <FlatList
          data={jobSections}
          keyExtractor={(item) => item.title}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
          }
          renderItem={({ item: section }) => (
            <View style={styles.sectionContainer}>
              <SectionLabel label={section.title} style={styles.sectionLabel} />
              {section.data.map((job, i) => {
                const unsynced = isJobUnsynced(job.id)
                const scheduled = new Date(job.scheduledAt)
                const isNext = job.id === firstUpcomingId
                const duration = formatDuration(job.estimatedDurationMin)
                return (
                  <View key={job.id} style={isNext ? styles.nextRowWrap : undefined}>
                    {isNext ? <View style={styles.nextBar} /> : null}
                    <ListRow
                      size="lg"
                      divider={i < section.data.length - 1}
                      leading={
                        <View style={styles.jobTimeContainer}>
                          <View style={styles.timeRow}>
                            <AppText variant="navTitle" tabular>
                              {format(scheduled, 'h:mm')}
                            </AppText>
                            <AppText variant="micro" tone="muted">
                              {format(scheduled, 'a').toLowerCase()}
                            </AppText>
                          </View>
                          {isNext ? (
                            <AppText variant="micro" tone="accent">
                              Next
                            </AppText>
                          ) : duration ? (
                            <AppText variant="caption" tone="muted">
                              {duration}
                            </AppText>
                          ) : null}
                          {unsynced ? (
                            <MaterialCommunityIcons
                              name="alert-circle"
                              size={14}
                              color={colors.warnText}
                              style={styles.unsyncedDot}
                            />
                          ) : null}
                        </View>
                      }
                      title={job.title}
                      subtitle={`${job.customerName || 'Customer'} · ${job.address}`}
                      trailing={
                        <StatusText
                          label={statusLabel(job.status)}
                          tone={getStatusTone(job.status)}
                          size="sm"
                        />
                      }
                      onPress={() => navigation.navigate('JobDetail', { jobId: job.id })}
                    />
                  </View>
                )
              })}
            </View>
          )}
          contentContainerStyle={styles.listContent}
        />
      )}

      <Fab
        accessibilityLabel="New job"
        onPress={() => navigation.navigate('NewJob')}
      />
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  headerPad: {
    paddingHorizontal: t.size.screenPadding,
    paddingTop: t.space.s,
  },
  searchBar: {
    paddingHorizontal: t.size.screenPadding,
    marginTop: t.space.s,
  },
  segmentWrap: {
    paddingHorizontal: t.size.screenPadding,
    marginTop: t.space.m,
    marginBottom: t.space.s,
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingHorizontal: t.size.screenPadding,
    paddingBottom: t.size.fab + t.space.xxl,
  },
  sectionContainer: {
    marginTop: t.space.m,
  },
  sectionLabel: {
    marginBottom: t.space.xs,
  },
  nextRowWrap: {
    position: 'relative',
    paddingLeft: t.space.sm,
  },
  nextBar: {
    position: 'absolute',
    left: 0,
    top: t.space.sm,
    bottom: t.space.sm,
    width: 3,
    borderRadius: 2,
    backgroundColor: t.colors.accent,
  },
  jobTimeContainer: {
    width: 72,
    gap: 2,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  unsyncedDot: {
    marginTop: 2,
  },
}))
