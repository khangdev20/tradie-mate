import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Alert, View } from 'react-native'
import { Calendar } from 'react-native-calendars'
import { format } from 'date-fns'
import {
  AppText,
  EmptyState,
  ListRow,
  NavHeader,
  Screen,
  SectionLabel,
  makeStyles,
  useTheme,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'
import { trackEvent } from '../../services/analytics'
import { statusLabel } from '../../utils/statusLabel'

export function CalendarScreen({ navigation }: any) {
  const styles = useStyles()
  const { colors, scheme } = useTheme()
  const [jobs, setJobs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'))

  const loadJobs = useCallback(async () => {
    try {
      const res = (await api.get('/jobs')) as any
      setJobs(res?.data?.jobs ?? res?.data ?? [])
    } catch {
      Alert.alert('Error', 'Failed to load schedule')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadJobs()
    trackEvent('calendar_viewed')
  }, [loadJobs])

  const markedDates = useMemo(() => {
    const marks = jobs.reduce((acc: Record<string, any>, job) => {
      if (!job.scheduledAt) return acc
      const key = format(new Date(job.scheduledAt), 'yyyy-MM-dd')
      acc[key] = { marked: true, dotColor: colors.accent }
      return acc
    }, {})

    if (marks[selectedDate]) {
      marks[selectedDate] = { ...marks[selectedDate], selected: true, selectedColor: colors.accent }
    } else {
      marks[selectedDate] = { selected: true, selectedColor: colors.accent }
    }
    return marks
  }, [jobs, selectedDate, colors.accent])

  const dayJobs = jobs.filter(
    (j) => j.scheduledAt && format(new Date(j.scheduledAt), 'yyyy-MM-dd') === selectedDate,
  )

  const header = (
    <NavHeader
      title="Schedule"
      onLeadingPress={() => navigation.goBack()}
    />
  )

  if (loading) {
    return (
      <Screen scroll={false} header={header}>
        <View style={styles.centered}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      </Screen>
    )
  }

  return (
    <Screen header={header}>
      <View style={styles.calendarCard}>
        <Calendar
          key={scheme}
          markedDates={markedDates}
          onDayPress={(day) => setSelectedDate(day.dateString)}
          theme={{
            backgroundColor: colors.fill,
            calendarBackground: colors.fill,
            textSectionTitleColor: colors.textMuted,
            selectedDayBackgroundColor: colors.accent,
            selectedDayTextColor: colors.onAccent,
            todayTextColor: colors.accentText,
            dayTextColor: colors.text,
            textDisabledColor: colors.textSubtle,
            monthTextColor: colors.text,
            arrowColor: colors.accentText,
            dotColor: colors.accent,
          }}
        />
      </View>

      <SectionLabel label={format(new Date(selectedDate), 'EEEE d MMMM')} style={styles.sectionLabel} />

      {dayJobs.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="No jobs scheduled"
          message="Tap another date to see scheduled work."
        />
      ) : (
        <View style={styles.list}>
          {dayJobs.map((job, idx) => (
            <ListRow
              key={job.id}
              title={job.title}
              subtitle={`${statusLabel(job.status)} · ${job.address || 'No address'}`}
              chevron
              divider={idx < dayJobs.length - 1}
              onPress={() =>
                navigation.navigate('Jobs', {
                  screen: 'JobDetail',
                  initial: false,
                  params: { jobId: job.id },
                })
              }
            />
          ))}
          <AppText variant="caption" tone="subtle" style={styles.rescheduleHint}>
            Open a job to edit its time or reschedule.
          </AppText>
        </View>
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
  calendarCard: {
    marginTop: t.space.m,
    borderRadius: t.radius.card,
    backgroundColor: t.colors.fill,
    overflow: 'hidden',
    paddingVertical: t.space.s,
  },
  sectionLabel: {
    marginTop: t.space.l,
    marginBottom: t.space.s,
  },
  list: {
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
  },
  rescheduleHint: {
    marginTop: t.space.m,
  },
}))
