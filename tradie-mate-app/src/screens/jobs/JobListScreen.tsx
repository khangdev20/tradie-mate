import React, { useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import { differenceInMinutes, format, isToday, isTomorrow, startOfDay } from 'date-fns'
import {
  AppText,
  EmptyState,
  Fab,
  IconButton,
  LargeTitle,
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
import { jobStatusDisplay } from '../../utils/jobStatus'
import { formatDuration } from '../../utils/when'

type JobTab = 'upcoming' | 'done' | 'all'

const DONE_STATUSES = new Set(['COMPLETED', 'INVOICED', 'CANCELLED'])

const JOB_SEGMENTS: Array<{ value: JobTab; label: string }> = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'done', label: 'Done' },
  { value: 'all', label: 'All' },
]

const STATE_AND_POSTCODE = /(^|\s+)(QLD|NSW|VIC|SA|WA|TAS|NT|ACT)\b.*$/i
const TRAILING_POSTCODE = /\s*\d{4}$/

/**
 * Suburb for a job row: the API's `suburb` when set, otherwise the part of the address
 * after the street ("14 Cleveland St, Paddington QLD 4064" → "Paddington").
 */
export function jobSuburb(job: { suburb?: string | null; address?: string | null }): string | null {
  if (job.suburb?.trim()) return job.suburb.trim()
  const parts = (job.address ?? '').split(',').map((part) => part.trim()).filter(Boolean)
  // Without a comma we cannot tell the street from the suburb.
  for (let i = parts.length - 1; i >= 1; i--) {
    if (/^australia$/i.test(parts[i])) continue
    const place = parts[i].replace(STATE_AND_POSTCODE, '').replace(TRAILING_POSTCODE, '').trim()
    if (place) return place
  }
  return null
}

/** Jobs.dc.html / Main.dc.html row subtitle: "Paddington · Sarah K.". */
export function jobSubtitle(job: { suburb?: string | null; address?: string | null; customerName?: string | null }): string {
  return [jobSuburb(job), job.customerName].filter(Boolean).join(' · ')
}

/** "Today · Tue 24 Nov", "Tomorrow · Wed 25 Nov", "Thu 26 Nov". */
export function jobDayLabel(date: Date): string {
  const day = format(date, 'EEE d MMM')
  if (isToday(date)) return `Today · ${day}`
  if (isTomorrow(date)) return `Tomorrow · ${day}`
  return day
}

const timeOf = (job: any) => (job.scheduledAt ? new Date(job.scheduledAt).getTime() : NaN)

/** Scheduled jobs by time; jobs with no time go last. */
function byTime(direction: 1 | -1) {
  return (a: any, b: any) => {
    const ta = timeOf(a)
    const tb = timeOf(b)
    if (Number.isNaN(ta) || Number.isNaN(tb)) return Number.isNaN(ta) ? (Number.isNaN(tb) ? 0 : 1) : -1
    return (ta - tb) * direction
  }
}

type JobSection = { key: string; title: string; data: any[] }

function groupByDay(jobList: any[], keyPrefix: string): JobSection[] {
  const sections: JobSection[] = []
  for (const job of jobList) {
    const time = timeOf(job)
    const dayKey = Number.isNaN(time) ? 'none' : String(startOfDay(time).getTime())
    const last = sections[sections.length - 1]
    if (last && last.key === `${keyPrefix}-${dayKey}`) {
      last.data.push(job)
    } else {
      sections.push({
        key: `${keyPrefix}-${dayKey}`,
        title: Number.isNaN(time) ? 'No date' : jobDayLabel(new Date(time)),
        data: [job],
      })
    }
  }
  return sections
}

/** "Next, in 40 min" for a job later today; "Next" otherwise. */
function nextHint(job: any, now: Date): string {
  const time = new Date(job.scheduledAt)
  if (!isToday(time)) return 'Next'
  const minutes = differenceInMinutes(time, now)
  return minutes >= 1 ? `Next, in ${formatDuration(minutes)}` : 'Next, now'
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

  const q = search.trim().toLowerCase()
  const matching = jobs.filter(
    (job) =>
      !q ||
      job.title?.toLowerCase().includes(q) ||
      job.customerName?.toLowerCase().includes(q) ||
      job.address?.toLowerCase().includes(q),
  )
  // Work still to do runs soonest first; finished work runs newest first (Jobs.dc.html).
  const toDo = matching.filter((job) => !DONE_STATUSES.has(job.status)).sort(byTime(1))
  const done = matching.filter((job) => DONE_STATUSES.has(job.status)).sort(byTime(-1))

  const now = new Date()
  const nextJob =
    tab === 'upcoming' ? toDo.find((job) => timeOf(job) >= now.getTime()) : undefined

  const jobSections =
    tab === 'upcoming'
      ? groupByDay(toDo, 'todo')
      : tab === 'done'
        ? groupByDay(done, 'done')
        : [...groupByDay(toDo, 'todo'), ...groupByDay(done, 'done')]

  const renderRow = (job: any, divider: boolean) => {
    const unsynced = isJobUnsynced(job.id)
    const scheduled = job.scheduledAt ? new Date(job.scheduledAt) : null
    const isNext = job.id === nextJob?.id
    const duration = job.estimatedDurationMin > 0 ? formatDuration(job.estimatedDurationMin) : null
    const hint = isNext ? nextHint(job, now) : null
    const subtitle = jobSubtitle(job)
    const status = jobStatusDisplay(job.status)
    const spoken = [
      job.title,
      scheduled ? format(scheduled, 'h:mm a') : null,
      hint ?? duration,
      subtitle,
      status.label,
      unsynced ? 'waiting to sync' : null,
    ]
      .filter(Boolean)
      .join(', ')

    return (
      <Pressable
        key={job.id}
        accessibilityRole="button"
        accessibilityLabel={spoken}
        onPress={() => navigation.navigate('JobDetail', { jobId: job.id })}
        style={({ pressed }) => [
          styles.row,
          divider && styles.rowDivider,
          isNext && styles.nextRow,
          pressed && styles.pressed,
        ]}
      >
        {isNext ? <View style={styles.nextBar} /> : null}
        <View style={styles.timeColumn}>
          {scheduled ? (
            <View style={styles.timeRow}>
              <AppText variant="navTitle">
                {format(scheduled, 'h:mm')}
              </AppText>
              <AppText variant="micro" tone="muted">
                {format(scheduled, 'a').toLowerCase()}
              </AppText>
            </View>
          ) : null}
          {hint ? (
            <AppText variant="micro" weight="600" tone="accent" style={styles.timeNote}>
              {hint}
            </AppText>
          ) : duration ? (
            <AppText variant="caption" tone="muted" style={styles.timeNote}>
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
        <View style={styles.rowText}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {job.title}
          </AppText>
          {subtitle ? (
            <AppText variant="label" tone="muted" numberOfLines={1} style={styles.subtitle}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
        <StatusText label={status.label} tone={status.tone} emphasis={status.emphasis} size="sm" />
      </Pressable>
    )
  }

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
          keyExtractor={(item) => item.key}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
          }
          renderItem={({ item: section }) => (
            <View>
              <SectionLabel
                label={section.title}
                meta={`${section.data.length} ${section.data.length === 1 ? 'job' : 'jobs'}`}
                style={styles.dayHead}
              />
              {section.data.map((job, i) => renderRow(job, i > 0))}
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
    marginBottom: t.space.xs,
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
  // Jobs.dc.html .dayhead: 20px above, 4px below.
  dayHead: {
    paddingTop: t.space.ml,
    paddingBottom: t.space.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: t.size.rowLg,
    paddingVertical: t.space.sm,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
  },
  nextRow: {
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
  timeColumn: {
    width: 72,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  timeNote: {
    marginTop: 3,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  subtitle: {
    marginTop: 1,
  },
  unsyncedDot: {
    marginTop: 2,
  },
  pressed: {
    opacity: 0.6,
  },
}))
