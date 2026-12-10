import React, { useState, useEffect } from 'react'
import { View, FlatList, RefreshControl, ActivityIndicator } from 'react-native'
import {
  useTheme,
  makeStyles,
  LargeTitle,
  IconButton,
  SearchField,
  Chip,
  SectionLabel,
  ListRow,
  StatusText,
  EmptyState,
  AppText,
} from '@tradiemate/ui-native'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import { format, isToday, isTomorrow, isPast } from 'date-fns'
import api from '../../services/apiService'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { saveLocalJobs, getLocalJobs } from '../../offline/repositories/jobRepository'
import { statusLabel } from '../../utils/statusLabel'

const STATUS_FILTERS = ['ALL', 'UPCOMING', 'COMMUTING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']

export function JobListScreen({ navigation }: any) {
  const { colors } = useTheme()
  const styles = useStyles()
  const [jobs, setJobs] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [filter, setFilter] = useState('ALL')
  const [search, setSearch] = useState('')
  const { queue } = useOfflineQueue()

  const loadJobs = async () => {
    try {
      setLoading(true)
      const res = await api.get('/jobs') as any
      if (res && res.success) {
        const remoteJobs = res.data.jobs || []
        setJobs(remoteJobs)
        await saveLocalJobs(remoteJobs.map((job: any) => ({
          id: job.id,
          title: job.title,
          status: job.status,
          description: job.description,
          address: job.address,
          customerName: job.customerName,
          scheduledAt: job.scheduledAt,
          photos: job.photos,
          notes: job.notes,
        })))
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

  // Check if a job has pending offline status updates
  const isJobUnsynced = (jobId: string) => {
    return queue.some((item) => item.action === 'UPDATE_STATUS' && item.payload.jobId === jobId)
  }

  const getStatusTone = (status: string) => {
    switch (status) {
      case 'COMPLETED': return 'positive'
      case 'COMMUTING': return 'neutral'
      case 'IN_PROGRESS': return 'positive'
      case 'UPCOMING':
      case 'PENDING': return 'warning'
      case 'CANCELLED': return 'danger'
      default: return 'neutral'
    }
  }

  const filteredJobs = jobs.filter((job) => {
    const matchesFilter =
      filter === 'ALL' ||
      job.status === filter ||
      (filter === 'UPCOMING' && job.status === 'PENDING')
    const matchesSearch =
      job.title.toLowerCase().includes(search.toLowerCase()) ||
      job.customerName?.toLowerCase().includes(search.toLowerCase()) ||
      job.address.toLowerCase().includes(search.toLowerCase())
    return matchesFilter && matchesSearch
  })

  // Grouping jobs by Date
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
    <View style={styles.container}>
      <View style={styles.headerPad}>
        <LargeTitle
          title="My Jobs"
          right={
            <IconButton
              icon="plus"
              accessibilityLabel="New job"
              onPress={() => navigation.navigate('NewJob')}
            />
          }
        />
      </View>

      {/* Search Input */}
      <View style={styles.searchBar}>
        <SearchField
          accessibilityLabel="Search jobs"
          placeholder="Search client, job title, or address..."
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {/* Filter Row */}
      <View style={styles.filterRow}>
        <FlatList
          data={STATUS_FILTERS}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => item}
          renderItem={({ item }) => (
            <Chip
              role="radio"
              label={statusLabel(item)}
              selected={filter === item}
              onPress={() => setFilter(item)}
            />
          )}
          contentContainerStyle={styles.filterContent}
        />
      </View>

      {loading && !refreshing ? (
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : jobSections.length === 0 ? (
        <EmptyState
          title="No jobs found"
          message={search || filter !== 'ALL' ? "Try adjusting your search query or status filter." : "Get started by adding your first job today."}
          icon="briefcase"
          actionLabel={search || filter !== 'ALL' ? undefined : "Add First Job"}
          onActionPress={search || filter !== 'ALL' ? undefined : () => navigation.navigate('NewJob')}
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
                return (
                  <ListRow
                    key={job.id}
                    size="lg"
                    divider={i < section.data.length - 1}
                    leading={
                      <View style={styles.jobTimeContainer}>
                        <AppText variant="bodyStrong">
                          {format(new Date(job.scheduledAt), 'HH:mm')}
                        </AppText>
                        {unsynced && (
                          <MaterialCommunityIcons
                            name="alert-circle"
                            size={14}
                            color={colors.warnText}
                            style={styles.unsyncedDot}
                          />
                        )}
                      </View>
                    }
                    title={job.title}
                    subtitle={`${job.customerName || 'No Name'} · ${job.address}`}
                    trailing={<StatusText label={statusLabel(job.status)} tone={getStatusTone(job.status)} size="sm" />}
                    chevron
                    onPress={() => navigation.navigate('JobDetail', { jobId: job.id })}
                  />
                )
              })}
            </View>
          )}
          contentContainerStyle={styles.listContent}
        />
      )}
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
  },
  searchBar: {
    paddingHorizontal: t.size.screenPadding,
    marginBottom: t.space.m,
  },
  filterRow: {
    marginBottom: t.space.m,
  },
  filterContent: {
    paddingHorizontal: t.size.screenPadding,
    gap: t.space.s,
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingBottom: t.space.xxl,
  },
  sectionContainer: {
    paddingHorizontal: t.size.screenPadding,
    marginBottom: t.space.l,
  },
  sectionLabel: {
    marginBottom: t.space.s,
  },
  jobTimeContainer: {
    width: 60,
    flexDirection: 'row',
    alignItems: 'center',
  },
  unsyncedDot: {
    marginLeft: 4,
  },
}))