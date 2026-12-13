// GPS tracking during commute — batches to the API (max 20 points / 5s), which owns
// the live tracking state, server-side ETA and the Firestore doc (ADR-0055).
import { PermissionsAndroid, Platform } from 'react-native'
import Geolocation from '@react-native-community/geolocation'
import api, { ApiError } from './apiService'

const BATCH_INTERVAL_MS = 5000
const MAX_BATCH_SIZE = 20
// Keep at most this many unsent points while offline (newest win).
const MAX_BUFFERED_POINTS = 500

let locationBuffer: Array<{
  lat: number
  lng: number
  accuracy: number
  heading?: number
  speedMetersPerSecond?: number
  recorded_at: string
  job_id: string
}> = []
let intervalId: ReturnType<typeof setInterval> | null = null
let watchId: number | null = null
let activeJobId: string | null = null
let lastFlushAt = 0
let flushing = false

export type LatLng = {
  latitude: number
  longitude: number
}

export async function requestForegroundLocationPermission() {
  if (Platform.OS === 'android') {
    const fine = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
    )
    if (fine !== PermissionsAndroid.RESULTS.GRANTED) return false

    if (Platform.Version >= 29) {
      const background = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION
      )
      return background === PermissionsAndroid.RESULTS.GRANTED || fine === PermissionsAndroid.RESULTS.GRANTED
    }
    return true
  }

  Geolocation.requestAuthorization()
  return true
}

export async function getCurrentPosition(): Promise<LatLng & { accuracy: number }> {
  const granted = await requestForegroundLocationPermission()
  if (!granted) {
    await api.post('/maps/location-event', {
      eventType: 'PERMISSION_DENIED',
      metadata: { scope: 'foreground' },
    }).catch(() => undefined)
    throw new Error('Location permission denied')
  }

  return new Promise((resolve, reject) => {
    Geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        })
      },
      async (error) => {
        await api.post('/maps/location-event', {
          eventType: 'STALE_LOCATION',
          metadata: { message: error.message },
        }).catch(() => undefined)
        reject(error)
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
    )
  })
}

export async function getCurrentLocation(): Promise<LatLng & { accuracyMeters?: number }> {
  const position = await getCurrentPosition()
  return {
    latitude: position.latitude,
    longitude: position.longitude,
    accuracyMeters: position.accuracy,
  }
}

async function flushBatch(jobId: string) {
  if (flushing || locationBuffer.length === 0) return
  flushing = true
  lastFlushAt = Date.now()

  const batch = locationBuffer.splice(0, MAX_BATCH_SIZE)

  try {
    await api.post('/maps/location-batch', {
      jobId,
      points: batch.map(({ job_id: _job_id, ...point }) => point),
    })
  } catch (err) {
    if (err instanceof ApiError && err.code === 'TRACKING_NOT_ACTIVE') {
      // The commute ended elsewhere (another device, the panel, or it expired).
      flushing = false
      await stopTracking()
      return
    }
    if (err instanceof ApiError && err.status === 400) {
      console.warn('GPS batch rejected, dropping it:', err.message)
    } else {
      console.warn('GPS batch flush failed, re-queuing:', err)
      locationBuffer.unshift(...batch)
      if (locationBuffer.length > MAX_BUFFERED_POINTS) {
        locationBuffer.splice(0, locationBuffer.length - MAX_BUFFERED_POINTS)
      }
    }
  } finally {
    flushing = false
  }
}

/**
 * Start sending GPS for a commute. Safe to call again for the same job (no-op),
 * e.g. when the job screen is reopened while the commute is still running.
 */
export async function startTracking(jobId: string) {
  if (activeJobId === jobId && watchId !== null) return
  if (activeJobId && activeJobId !== jobId) await stopTracking()

  activeJobId = jobId

  // iOS only keeps updates flowing with the screen locked when background updates are
  // enabled, which the library only does for an "always" authorization request.
  Geolocation.setRNConfiguration?.({
    skipPermissionRequests: false,
    authorizationLevel: 'always',
    enableBackgroundLocationUpdates: true,
  })

  const granted = await requestForegroundLocationPermission()
  if (!granted) {
    activeJobId = null
    await api.post('/maps/location-event', {
      jobId,
      eventType: 'PERMISSION_DENIED',
      metadata: { scope: 'foreground' },
    }).catch(() => undefined)
    return
  }

  await api.post('/maps/location-event', {
    jobId,
    eventType: 'ROUTE_STARTED',
  }).catch(() => undefined)

  watchId = Geolocation.watchPosition(
    (position) => {
      locationBuffer.push({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy,
        heading: position.coords.heading ?? undefined,
        speedMetersPerSecond: position.coords.speed ?? undefined,
        recorded_at: new Date().toISOString(),
        job_id: jobId,
      })
      if (locationBuffer.length > MAX_BUFFERED_POINTS) {
        locationBuffer.splice(0, locationBuffer.length - MAX_BUFFERED_POINTS)
      }
      // Timers can be paused in the background; position callbacks keep firing.
      if (Date.now() - lastFlushAt >= BATCH_INTERVAL_MS || locationBuffer.length >= MAX_BATCH_SIZE) {
        void flushBatch(jobId)
      }
    },
    (error) => {
      api.post('/maps/location-event', {
        jobId,
        eventType: 'STALE_LOCATION',
        metadata: { code: error.code, message: error.message },
      }).catch(() => undefined)
    },
    { enableHighAccuracy: true, distanceFilter: 10 }
  )

  intervalId = setInterval(() => {
    if (activeJobId) void flushBatch(activeJobId)
  }, BATCH_INTERVAL_MS)
}

export async function stopTracking() {
  const jobId = activeJobId
  activeJobId = null

  if (intervalId) {
    clearInterval(intervalId)
    intervalId = null
  }
  if (watchId !== null) {
    Geolocation.clearWatch(watchId)
    watchId = null
  }

  if (jobId && locationBuffer.length > 0) {
    await flushBatch(jobId).catch(() => undefined)
  }
  locationBuffer = []
}
