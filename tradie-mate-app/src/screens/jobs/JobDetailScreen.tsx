import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { View, Linking, TextInput, Alert, ActivityIndicator, Image, KeyboardAvoidingView, Platform, Share } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  useTheme,
  makeStyles,
  Screen,
  NavHeader,
  ScreenFooter,
  Button,
  SectionLabel,
  StatusText,
  SlideAction,
  AppText,
  Icon,
} from '@tradiemate/ui-native'
import { TradieMapView } from '../../components/maps/TradieMapView'
import api from '../../services/apiService'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import { startTracking, stopTracking, getCurrentPosition } from '../../services/location'
import { useHaptics } from '@tradiemate/ui-native'
import { trackEvent } from '../../services/analytics'
import { isToday } from 'date-fns'
import { jobStatusDisplay } from '../../utils/jobStatus'
import { formatClock, formatDuration, formatNextUp } from '../../utils/when'

/** JobDetail.dc.html status line: "Today 8:00 AM", "Tomorrow 9:00 AM", "Thu 17 Dec 9:00 AM". */
function formatJobTime(date: Date): string {
  return isToday(date) ? `Today ${formatClock(date)}` : formatNextUp(date)
}

export function JobDetailScreen({ route, navigation }: any) {
  const { jobId } = route.params
  const { colors } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { isConnected } = useNetworkState()
  const { addToQueue, queue } = useOfflineQueue()
  const { triggerLight, triggerSuccess } = useHaptics()

  const [job, setJob] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [notes, setNotes] = useState('')
  const [notesSaving, setNotesSaving] = useState(false)
  const notesSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Map Routing parameters
  const [tradieCoords, setTradieCoords] = useState<{ latitude: number; longitude: number } | null>(null)
  const [routePolyline, setRoutePolyline] = useState<string | null>(null)
  const [etaMins, setEtaMins] = useState<number | null>(null)
  const [etaStatus, setEtaStatus] = useState<'LIVE' | 'STALE' | 'NO SIGNAL' | 'ROUTE UNAVAILABLE'>('LIVE')
  // Customer tracking link from start-commute (or the job, after a restart). null = SMS state unknown.
  const [trackingUrl, setTrackingUrl] = useState<string | null>(null)
  const [smsSent, setSmsSent] = useState<boolean | null>(null)

  const destinationCoords = useMemo(() => {
    const latitude = parseFloat(job?.lat)
    const longitude = parseFloat(job?.lng)
    // The API saves 0,0 when it could not find the address, so that is "no location" too
    const found = Number.isFinite(latitude) && Number.isFinite(longitude) && (latitude !== 0 || longitude !== 0)
    return found ? { latitude, longitude } : null
  }, [job?.lat, job?.lng])

  const loadJob = useCallback(async () => {
    try {
      setLoading(true)
      // Check if job exists in offline queue
      const offlineJob = queue.find(item => item.action === 'CREATE_JOB' && item.payload.id === jobId)
      if (offlineJob) {
        setJob(offlineJob.payload)
        setNotes(offlineJob.payload.notes || '')
        return
      }

      const res = await api.get(`/jobs/${jobId}`) as any
      if (res && res.success) {
        setJob(res.data)
        setNotes(res.data.notes || '')
      }
    } catch (error) {
      console.warn('Failed to load job details:', error)
    } finally {
      setLoading(false)
    }
  }, [jobId, queue])

  useEffect(() => {
    loadJob()
    trackEvent('job_detail_opened', { jobId })
    return () => {
      // Tracking keeps running when the tradie leaves this screen; it stops on the
      // next status change (ADR-0055).
      // Clear any pending notes save timer on unmount
      if (notesSaveTimerRef.current) clearTimeout(notesSaveTimerRef.current)
    }
  }, [jobId, loadJob])

  // Resume GPS when a commute is already running (app restart, screen reopened).
  const jobStatus = job?.status
  const jobTrackingUrl = job?.trackingUrl
  useEffect(() => {
    if (jobStatus !== 'COMMUTING') return
    if (jobTrackingUrl) setTrackingUrl((current) => current ?? jobTrackingUrl)
    startTracking(jobId).catch((err) => console.warn('Could not resume tracking:', err))
  }, [jobId, jobStatus, jobTrackingUrl])

  const shareTrackingLink = useCallback(async () => {
    if (!trackingUrl) return
    const name = job?.customerName ? ` ${job.customerName.split(' ')[0]}` : ''
    try {
      await Share.share({ message: `Hi${name}, I'm on my way. Track my arrival: ${trackingUrl}` })
    } catch (err) {
      console.warn('Share failed:', err)
    }
  }, [trackingUrl, job?.customerName])

  // Debounced notes auto-save (1.5s after user stops typing)
  const handleNotesChange = useCallback((text: string) => {
    setNotes(text)
    if (notesSaveTimerRef.current) clearTimeout(notesSaveTimerRef.current)
    notesSaveTimerRef.current = setTimeout(async () => {
      if (!isConnected) return // skip if offline; notes stored in local state
      try {
        setNotesSaving(true)
        await api.patch(`/jobs/${jobId}/notes`, { notes: text })
        setJob((current: any) => current ? { ...current, notes: text } : current)
      } catch (err) {
        console.warn('Notes auto-save failed:', err)
      } finally {
        setNotesSaving(false)
      }
    }, 1500)
  }, [jobId, isConnected])
  useEffect(() => {
    getCurrentPosition()
      .then((coords) => {
        setTradieCoords({ latitude: coords.latitude, longitude: coords.longitude })
        setEtaStatus('LIVE')
      })
      .catch(() => {
        setEtaStatus('STALE')
        api.post('/maps/location-event', {
          jobId,
          eventType: 'STALE_LOCATION',
        }).catch(() => {})
      })
  }, [jobId])

  // Map directions lookup
  useEffect(() => {
    // Only a real position and a real job location can give a commute time
    if (!tradieCoords) return
    if (!destinationCoords) {
      if (job) setEtaStatus('ROUTE UNAVAILABLE')
      return
    }

    const fetchRoute = async () => {
      try {
        const res = await api.post('/maps/route', {
          origin: { latitude: tradieCoords.latitude, longitude: tradieCoords.longitude },
          destination: destinationCoords,
        }) as any

        if (res && res.success) {
          setRoutePolyline(res.data.polyline)
          setEtaMins(Math.round((res.data.trafficDurationSeconds || res.data.durationSeconds) / 60))
          setEtaStatus('LIVE')
        }
      } catch (err) {
        console.warn('Route retrieval failed:', err)
        setEtaStatus('ROUTE UNAVAILABLE')
      }
    }

    if (isConnected) {
      fetchRoute()
    } else {
      setEtaStatus('NO SIGNAL')
    }
  }, [job, tradieCoords, destinationCoords, isConnected])

  const handleStatusTransition = async (newStatus: string) => {
    if (!job) return

    triggerLight()

    if (!isConnected) {
      addToQueue('UPDATE_STATUS', { jobId, status: newStatus, timestamp: new Date().toISOString() })
      setJob({ ...job, status: newStatus })
      Alert.alert('Offline status updated', `Transition queued to: ${newStatus}`)
      return
    }

    try {
      if (newStatus === 'COMMUTING') {
        const res = await api.post(`/jobs/${jobId}/start-commute`) as any
        if (res?.success) {
          triggerSuccess()
          trackEvent('job_status_changed', { jobId, status: 'COMMUTING' })
          setTrackingUrl(res.data?.trackingUrl ?? null)
          setSmsSent(typeof res.data?.smsSent === 'boolean' ? res.data.smsSent : null)
          setJob({ ...job, status: 'COMMUTING', trackingUrl: res.data?.trackingUrl ?? null })
          await startTracking(jobId)
        }
        return
      }

      if (job.status === 'COMMUTING') {
        await stopTracking()
        await api.post(`/jobs/${jobId}/end-commute`).catch(() => undefined)
        setTrackingUrl(null)
        setSmsSent(null)
      }

      const res = await api.patch(`/jobs/${jobId}/status`, { status: newStatus }) as any
      if (res?.success) {
        triggerSuccess()
        trackEvent('job_status_changed', { jobId, status: newStatus })
        setJob({ ...job, ...res.data })

        if (newStatus === 'COMPLETED') {
          Alert.alert(
            'Job Completed',
            'Would you like to generate the invoice for this job now?',
            [
              { text: 'Create Invoice', onPress: () => navigation.navigate('Invoice', { jobId: job.id }) },
              { text: 'Later', style: 'cancel' },
            ]
          )
        }
      }
    } catch (err: any) {
      Alert.alert('Transition Error', err.message || 'Status transition blocked.')
      loadJob()
    }
  }

  const getSlideTextAndAction = () => {
    if (!job) return { text: '', action: () => {} }
    switch (job.status) {
      case 'UPCOMING':
      case 'PENDING':
        return { text: 'Slide to start commute', action: () => handleStatusTransition('COMMUTING') }
      case 'COMMUTING':
        return { text: 'Slide to arrive and start job', action: () => handleStatusTransition('IN_PROGRESS') }
      case 'IN_PROGRESS':
        return { text: 'Slide to complete job', action: () => handleStatusTransition('COMPLETED') }
      default:
        return { text: '', action: () => {} }
    }
  }

  const saveNotes = async () => {
    if (notesSaveTimerRef.current) clearTimeout(notesSaveTimerRef.current)
    if (!job || notes === (job.notes || '')) return
    if (!isConnected) return

    try {
      await api.patch(`/jobs/${jobId}`, { notes })
      setJob({ ...job, notes })
    } catch (err) {
      console.warn('Failed to save notes:', err)
    }
  }

  const { text: slideText, action: slideAction } = getSlideTextAndAction()

  const plainHeader = <NavHeader title="Job" onLeadingPress={() => navigation.goBack()} />

  if (loading) {
    return (
      <Screen header={plainHeader}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      </Screen>
    )
  }

  if (!job) {
    return (
      <Screen header={plainHeader}>
        <View style={styles.center}>
          <AppText tone="muted">Unable to load job details.</AppText>
        </View>
      </Screen>
    )
  }

  const hasUnsyncedStatus = queue.some(item => item.action === 'UPDATE_STATUS' && item.payload.jobId === jobId)
  const photos: string[] = job.photos ?? []
  const status = jobStatusDisplay(job.status)
  const timing = [
    job.scheduledAt ? formatJobTime(new Date(job.scheduledAt)) : '',
    job.estimatedDurationMin ? formatDuration(job.estimatedDurationMin) : '',
  ].filter(Boolean).join(' · ')

  const primaryAction = slideText ? (
    <SlideAction label={slideText} onComplete={slideAction} />
  ) : job.status === 'COMPLETED' ? (
    <Button label="Generate invoice" size="lg" onPress={() => navigation.navigate('Invoice', { jobId: job.id })} />
  ) : null

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
      <Screen
        scroll
        contentStyle={[styles.content, !primaryAction && { paddingBottom: insets.bottom + 24 }]}
        header={
          <NavHeader
            title="Job"
            onLeadingPress={() => navigation.goBack()}
            right={
              hasUnsyncedStatus ? (
                <View style={styles.unsyncedIcon} accessible accessibilityLabel="Status change waiting to sync">
                  <Icon name="wifiOff" size={20} color={colors.warnText} />
                </View>
              ) : undefined
            }
          />
        }
        footer={primaryAction ? <ScreenFooter divider>{primaryAction}</ScreenFooter> : undefined}
      >
        <View style={styles.summary}>
          <View style={styles.statusRow}>
            <StatusText label={status.label} tone={status.tone} emphasis={status.emphasis} />
            {timing ? <AppText variant="label" tone="muted" style={styles.timing}>· {timing}</AppText> : null}
          </View>
          <AppText variant="title" accessibilityRole="header" style={styles.title}>{job.title}</AppText>
          <AppText variant="bodySm" tone="muted" style={styles.place}>
            {[job.address, job.customerName || 'No customer name'].filter(Boolean).join('\n')}
          </AppText>
        </View>

        <View style={styles.contactButtons}>
          <Button
            label="Call"
            icon="phone"
            variant="secondary"
            size="lg"
            style={styles.contactButton}
            disabled={!job.customerPhone}
            onPress={() => Linking.openURL(`tel:${job.customerPhone}`)}
          />
          <Button
            label="Message"
            icon="message"
            variant="secondary"
            size="lg"
            style={styles.contactButton}
            disabled={!job.customerPhone}
            onPress={() => Linking.openURL(`sms:${job.customerPhone}`)}
          />
        </View>

        {job.status === 'COMMUTING' && trackingUrl ? (
          <View style={styles.trackingCard}>
            <SectionLabel label="Customer tracking link" />
            <AppText tone="muted">
              {smsSent === true
                ? 'Sent to your customer by text. You can share it again.'
                : smsSent === false
                  ? 'Not sent by text. Share it with your customer so they can follow your arrival.'
                  : 'Your customer can follow your arrival with this link.'}
            </AppText>
            <Button
              label="Share tracking link"
              icon="message"
              variant="secondary"
              size="lg"
              onPress={shareTrackingLink}
              accessibilityLabel="Share tracking link with customer"
            />
          </View>
        ) : null}

        <TradieMapView
          tradieCoords={tradieCoords}
          destinationCoords={destinationCoords}
          polyline={routePolyline}
          etaMins={etaMins}
          etaStatus={etaStatus}
        />

        <View>
          <View style={styles.notesHeader}>
            <SectionLabel label="Notes" />
            {notesSaving && (
              <AppText variant="caption" tone="muted" style={styles.savingText}>Saving...</AppText>
            )}
          </View>
          <TextInput
            style={styles.notesInput}
            multiline
            placeholder="Add specific job issues, requirements, or list materials used..."
            value={notes}
            onChangeText={handleNotesChange}
            onEndEditing={saveNotes}
            placeholderTextColor={colors.textSubtle}
            accessibilityLabel="Job notes"
          />
        </View>

        {photos.length > 0 ? (
          <View>
            <SectionLabel label="Photos" style={styles.sectionLabel} />
            <View style={styles.photoGrid}>
              {photos.map((uri, i) => (
                <Image
                  key={uri}
                  source={{ uri }}
                  style={styles.photoItem}
                  accessible
                  accessibilityLabel={`Job photo ${i + 1} of ${photos.length}`}
                />
              ))}
            </View>
          </View>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: { paddingTop: t.space.m, paddingBottom: t.space.l, gap: t.space.l },
  unsyncedIcon: {
    width: t.size.touch,
    height: t.size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summary: {},
  // JobDetail.dc.html: one muted line, "● Confirmed · Today 8:00 AM · 1 hr".
  statusRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  title: { marginTop: t.space.s },
  place: { marginTop: 6 },
  timing: { flexShrink: 1 },
  contactButtons: { flexDirection: 'row', gap: t.space.sm },
  contactButton: { flex: 1 },
  trackingCard: { gap: t.space.s },
  sectionLabel: {
    marginBottom: t.space.s,
  },
  notesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: t.space.s,
  },
  savingText: {
    fontStyle: 'italic',
  },
  notesInput: {
    backgroundColor: t.colors.fill,
    borderRadius: t.radius.control,
    padding: t.space.m,
    height: 120,
    textAlignVertical: 'top',
    fontSize: 14,
    color: t.colors.text,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: t.space.sm,
  },
  photoItem: {
    width: 80,
    height: 80,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.fill,
  },
}))
