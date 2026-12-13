import { and, eq } from 'drizzle-orm'
import { firestore } from '../config/firebase'
import { db } from '../config/db'
import { jobs } from '../db/schema/jobs'
import { locationEvents, trackingSessions } from '../db/schema/location'
import { MapboxService } from './mapbox.service'

export interface GpsPoint {
  lat: number
  lng: number
  accuracy?: number
  heading?: number
  speedMetersPerSecond?: number
  recorded_at: string
}

/** Server-side ETA is recomputed at most this often per job (ADR-0055). */
export const ETA_REFRESH_MS = 60_000

type Eta = { etaSeconds: number; distanceRemainingMeters: number; routePolyline: string | null }

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/** A GPS point the API will store: finite coordinates inside the valid lat/lng range. */
export function isValidGpsPoint(point: unknown): point is GpsPoint {
  if (!point || typeof point !== 'object') return false
  const { lat, lng } = point as Record<string, unknown>
  return isNumber(lat) && isNumber(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0)
}

function coordinate(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : null
}

export class LocationService {
  /** The caller's active tracking session for this job, or null. */
  static async activeSession(jobId: string, tradieId: string) {
    const [session] = await db
      .select()
      .from(trackingSessions)
      .where(and(
        eq(trackingSessions.jobId, jobId),
        eq(trackingSessions.tradieId, tradieId),
        eq(trackingSessions.isActive, true),
      ))
      .limit(1)
    return session ?? null
  }

  /** Driving ETA from the tradie's position to the job address. Never throws. */
  static async computeEta(jobId: string, origin: { latitude: number; longitude: number }): Promise<Eta | null> {
    try {
      const [job] = await db.select({ lat: jobs.lat, lng: jobs.lng }).from(jobs).where(eq(jobs.id, jobId)).limit(1)
      const latitude = coordinate(job?.lat)
      const longitude = coordinate(job?.lng)
      // 0,0 is how the API stores "address not found".
      if (latitude === null || longitude === null || (latitude === 0 && longitude === 0)) return null

      const route = await MapboxService.getDrivingRoute(origin, { latitude, longitude })
      if (!route) return null
      return {
        // `driving-traffic` duration already includes live traffic.
        etaSeconds: route.durationSeconds,
        distanceRemainingMeters: route.distanceMeters,
        routePolyline: route.polyline ?? null,
      }
    } catch (err) {
      console.warn('Tracking ETA calculation failed:', err)
      return null
    }
  }

  static async writeTrackingBatch(params: {
    tradieId: string
    jobId: string
    points: GpsPoint[]
    /** Session from activeSession(); used to throttle ETA refreshes. */
    session: { etaCalculatedAt: Date | null }
    now?: Date
  }) {
    const now = params.now ?? new Date()
    const latest = params.points[params.points.length - 1]

    const etaDue = !params.session.etaCalculatedAt ||
      now.getTime() - new Date(params.session.etaCalculatedAt).getTime() >= ETA_REFRESH_MS
    const eta = etaDue
      ? await this.computeEta(params.jobId, { latitude: latest.lat, longitude: latest.lng })
      : null

    await db
      .update(trackingSessions)
      .set({
        currentLat: String(latest.lat),
        currentLng: String(latest.lng),
        lastPingAt: now,
        ...(eta ? {
          etaMinutes: Math.ceil(eta.etaSeconds / 60),
          etaCalculatedAt: now,
          distanceRemainingKm: (eta.distanceRemainingMeters / 1000).toFixed(2),
        } : {}),
      })
      .where(and(eq(trackingSessions.jobId, params.jobId), eq(trackingSessions.tradieId, params.tradieId)))

    try {
      await firestore.collection('tracking').doc(params.jobId).set(
        {
          jobId: params.jobId,
          tradieId: params.tradieId,
          latitude: latest.lat,
          longitude: latest.lng,
          heading: latest.heading ?? 0,
          speedMetersPerSecond: latest.speedMetersPerSecond ?? 0,
          accuracy: latest.accuracy ?? null,
          ...(eta ? {
            etaSeconds: eta.etaSeconds,
            distanceRemainingMeters: eta.distanceRemainingMeters,
            routePolyline: eta.routePolyline,
            etaCalculatedAt: now.toISOString(),
          } : {}),
          status: 'COMMUTING',
          updatedAt: now.toISOString(),
          staleAfterSeconds: 20,
          batchSize: params.points.length,
        },
        { merge: true }
      )
    } catch (err) {
      // Postgres already holds the position, so the public page still works.
      console.warn('Firestore tracking write failed:', err)
    }

    await db.insert(locationEvents).values({
      tradieId: params.tradieId,
      jobId: params.jobId,
      eventType: 'LOCATION_BATCH_RECORDED',
      metadata: {
        count: params.points.length,
        latest,
      },
      createdAt: now,
    })

    return { etaSeconds: eta?.etaSeconds ?? null }
  }
}
