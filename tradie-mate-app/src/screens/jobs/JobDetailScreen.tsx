import React, { useState, useEffect, useRef, useCallback } from 'react'
import { View, Linking, TextInput, Alert, ActivityIndicator } from 'react-native'
import {
  useTheme,
  makeStyles,
  Screen,
  NavHeader,
  Card,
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

export function JobDetailScreen({ route, navigation }: any) {
  const { jobId } = route.params
  const { colors } = useTheme()
  const styles = useStyles()
  const { isConnected } = useNetworkState()
  const { addToQueue, queue } = useOfflineQueue()
  const { triggerLight, triggerSuccess } = useHaptics()

  const [job, setJob] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [notes, setNotes] = useState('')
  const [notesSaving, setNotesSaving] = useState(false)
  const [photos] = useState<string[]>([])
  const notesSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Map Routing parameters
  const [tradieCoords, setTradieCoords] = useState<{ latitude: number; longitude: number } | null>(null)
  const [routePolyline, setRoutePolyline] = useState<string | null>(null)
  const [etaMins, setEtaMins] = useState<number | null>(null)
  const [etaStatus, setEtaStatus] = useState<'LIVE' | 'STALE' | 'NO SIGNAL' | 'ROUTE UNAVAILABLE'>('LIVE')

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

        // Set fallback coordinates until GPS resolves
        const destLat = parseFloat(res.data.lat) || -27.4698
        const destLng = parseFloat(res.data.lng) || 153.0251
        setTradieCoords((prev) => prev ?? { latitude: destLat + 0.015, longitude: destLng - 0.015 })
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
      stopTracking()
      // Clear any pending notes save timer on unmount
      if (notesSaveTimerRef.current) clearTimeout(notesSaveTimerRef.current)
    }
  }, [jobId, loadJob])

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
    if (!job || !tradieCoords) return

    const fetchRoute = async () => {
      try {
        const destLat = parseFloat(job.lat) || -33.8915
        const destLng = parseFloat(job.lng) || 151.2503

        const res = await api.post('/maps/route', {
          origin: { latitude: tradieCoords.latitude, longitude: tradieCoords.longitude },
          destination: { latitude: destLat, longitude: destLng },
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
  }, [job, tradieCoords, isConnected])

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
          setJob({ ...job, status: 'COMMUTING' })
          await startTracking(jobId)
        }
        return
      }

      if (job.status === 'COMMUTING') {
        await stopTracking()
        await api.post(`/jobs/${jobId}/end-commute`).catch(() => undefined)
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

  const getSlideTextAndAction = () => {
    if (!job) return { text: '', action: () => {} }
    switch (job.status) {
      case 'UPCOMING':
      case 'PENDING':
        return { text: 'Slide to Start Commute', action: () => handleStatusTransition('COMMUTING') }
      case 'COMMUTING':
        return { text: 'Slide to Arrive & Start Job', action: () => handleStatusTransition('IN_PROGRESS') }
      case 'IN_PROGRESS':
        return { text: 'Slide to Complete Job', action: () => handleStatusTransition('COMPLETED') }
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

  if (loading) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      </Screen>
    )
  }

  if (!job) {
    return (
      <Screen>
        <View style={styles.center}>
          <AppText tone="muted">Unable to load job details.</AppText>
        </View>
      </Screen>
    )
  }

  const hasUnsyncedStatus = queue.some(item => item.action === 'UPDATE_STATUS' && item.payload.jobId === jobId)

  return (
    <Screen
      scroll
      header={
        <NavHeader
          title="Job Details"
          onLeadingPress={() => navigation.goBack()}
          right={
            <View style={styles.badgeRow}>
              {hasUnsyncedStatus && (
                <View style={styles.unsyncedIcon}>
                  <Icon name="wifiOff" size={16} color={colors.warnText} />
                </View>
              )}
              <StatusText label={job.status} tone={getStatusTone(job.status)} size="sm" />
            </View>
          }
        />
      }
    >
      {/* Client details card */}
      <Card tone="surface" padding="lg" style={styles.clientCard}>
        <AppText variant="caption" tone="muted" style={styles.clientLabel}>CUSTOMER</AppText>
        <AppText variant="navTitle" style={styles.clientName}>{job.customerName || 'No customer name'}</AppText>
        <AppText variant="label" tone="muted" style={styles.clientPhone}>{job.customerPhone || 'No contact phone'}</AppText>

        <View style={styles.contactButtons}>
          <Button
            label="Call Client"
            icon="phone"
            variant="secondary"
            size="md"
            style={styles.contactButton}
            onPress={() => {
              if (job.customerPhone) Linking.openURL(`tel:${job.customerPhone}`)
            }}
          />
          <Button
            label="SMS Client"
            icon="message"
            variant="secondary"
            size="md"
            style={styles.contactButton}
            onPress={() => {
              if (job.customerPhone) Linking.openURL(`sms:${job.customerPhone}`)
            }}
          />
        </View>
      </Card>

      {/* Maps panel */}
      <View style={styles.section}>
        <SectionLabel label="Job Location" style={styles.sectionLabel} />
        <AppText variant="label" tone="muted" style={styles.addressText}>{job.address}</AppText>
        <TradieMapView
          tradieCoords={tradieCoords}
          destinationCoords={{ latitude: parseFloat(job.lat) || -33.8915, longitude: parseFloat(job.lng) || 151.2503 }}
          polyline={routePolyline}
          etaMins={etaMins}
          etaStatus={etaStatus}
        />
      </View>

      {/* Job Notes */}
      <View style={styles.section}>
        <View style={styles.notesHeader}>
          <SectionLabel label="Job Notes" />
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

      {/* Photos grid */}
      <View style={styles.section}>
        <View style={styles.photoHeaderRow}>
          <SectionLabel label="Photos" />
          <Button label="Add Photo" icon="camera" variant="text" size="sm" />
        </View>

        <View style={styles.photoGrid}>
          {photos.length === 0 ? (
            <Card tone="fill" padding="md" style={styles.noPhotosBox}>
              <AppText variant="label" tone="muted" align="center">No photos attached to job yet</AppText>
            </Card>
          ) : (
            photos.map((uri, idx) => (
              <View key={idx} style={styles.photoItem} />
            ))
          )}
        </View>
      </View>

      {/* Slide Action Confirmation footer */}
      {slideText ? (
        <View style={styles.sliderContainer}>
          <SlideAction label={slideText} onComplete={slideAction} />
        </View>
      ) : job.status === 'COMPLETED' ? (
        <Card tone="ctaTint" padding="lg" style={styles.completedBox}>
          <Icon name="checkCircle" size={32} color={colors.positiveDot} />
          <AppText variant="bodyStrong" tone="accent" style={styles.completedText}>Job Finished & Completed</AppText>
          <Button
            label="Generate Invoice"
            size="md"
            onPress={() => navigation.navigate('Invoice', { jobId: job.id })}
          />
        </Card>
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  unsyncedIcon: {
    marginRight: 8,
  },
  clientCard: {
    marginBottom: t.space.l,
  },
  clientLabel: {
    letterSpacing: 1,
    marginBottom: t.space.xs,
  },
  clientName: {
    marginBottom: 4,
  },
  clientPhone: {
    marginBottom: t.space.m,
  },
  contactButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: t.space.s,
  },
  contactButton: {
    flex: 0.48,
  },
  section: {
    marginBottom: t.space.l,
  },
  sectionLabel: {
    marginBottom: t.space.s,
  },
  addressText: {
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
  photoHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: t.space.s,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  noPhotosBox: {
    width: '100%',
    minHeight: 80,
    justifyContent: 'center',
  },
  photoItem: {
    width: 80,
    height: 80,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.fill,
    marginRight: t.space.sm,
  },
  sliderContainer: {
    marginVertical: t.space.l,
  },
  completedBox: {
    alignItems: 'center',
    marginVertical: t.space.l,
    gap: t.space.sm,
  },
  completedText: {
    marginTop: t.space.s,
    marginBottom: t.space.m,
  },
}))