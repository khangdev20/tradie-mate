import { FastifyInstance, FastifyRequest } from 'fastify'
import { requireAuth, requireOnboarded } from '../../middleware/auth.middleware'
import { MapboxService } from '../../services/mapbox.service'
import { LocationService, isValidGpsPoint, type GpsPoint } from '../../services/location.service'
import { db } from '../../config/db'
import { locationEvents } from '../../db/schema/location'
import { AppError } from '../../utils/errors'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function mapRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireAuth)
  fastify.addHook('preHandler', requireOnboarded)

  fastify.post('/geocode', async (request: FastifyRequest<{
    Body: { address: string }
  }>) => {
    const { address } = request.body
    if (!address) {
      throw new AppError('Address query parameter is required', 400, 'VALIDATION_ERROR')
    }

    const geocode = await MapboxService.geocodeAddress(address)
    if (!geocode) {
      throw new AppError('No map match for this address.', 404, 'GEOCODE_NOT_FOUND')
    }

    return {
      success: true,
      data: geocode,
    }
  })

  fastify.post('/route', async (request: FastifyRequest<{
    Body: {
      origin: { latitude: number; longitude: number }
      destination: { latitude: number; longitude: number }
      profile?: 'driving-traffic' | 'driving' | 'walking' | 'cycling'
    }
  }>) => {
    const { origin, destination, profile = 'driving-traffic' } = request.body

    if (!origin || !destination) {
      throw new AppError('Origin and destination coordinates are required.', 400, 'VALIDATION_ERROR')
    }

    const isAU = (lat: number, lng: number) => lat <= -9 && lat >= -45 && lng >= 110 && lng <= 155

    if (!isAU(origin.latitude, origin.longitude) || !isAU(destination.latitude, destination.longitude)) {
      throw new AppError('Coordinates must be within Australia boundary.', 400, 'VALIDATION_ERROR')
    }

    const route = await MapboxService.getDrivingRoute(origin, destination, profile)
    if (!route) {
      throw new AppError('Route is unavailable right now.', 503, 'ROUTE_UNAVAILABLE')
    }

    return {
      success: true,
      data: route,
    }
  })

  fastify.post('/location-event', async (request: FastifyRequest<{
    Body: {
      jobId?: string
      eventType: string
      metadata?: any
    }
  }>) => {
    const { jobId, eventType, metadata } = request.body
    const tradieId = request.tradie.id

    if (!eventType) {
      throw new AppError('Event type is required', 400, 'VALIDATION_ERROR')
    }

    const [event] = await db
      .insert(locationEvents)
      .values({
        tradieId,
        jobId: jobId ?? null,
        eventType,
        metadata: metadata ?? null,
        createdAt: new Date(),
      })
      .returning()

    return {
      success: true,
      data: { recorded: true, id: event.id },
    }
  })

  /**
   * Batched GPS updates during commute — Postgres session + Firestore + audit log.
   * Only the tradie who started the commute may write, and only while it is active
   * (ADR-0055). ETA is computed here, so clients no longer send it.
   */
  fastify.post('/location-batch', async (request: FastifyRequest<{
    Body: {
      jobId: string
      points: GpsPoint[]
    }
  }>) => {
    const { jobId, points } = request.body ?? ({} as { jobId?: string; points?: GpsPoint[] })
    const tradieId = request.tradie.id

    if (typeof jobId !== 'string' || !UUID.test(jobId) || !Array.isArray(points) || points.length === 0) {
      throw new AppError('jobId and at least one GPS point are required.', 400, 'VALIDATION_ERROR')
    }

    if (points.length > 20) {
      throw new AppError('Maximum 20 GPS points per batch.', 400, 'VALIDATION_ERROR')
    }

    if (!points.every(isValidGpsPoint)) {
      throw new AppError('Every GPS point needs a valid lat and lng.', 400, 'VALIDATION_ERROR')
    }

    const session = await LocationService.activeSession(jobId, tradieId)
    if (!session) {
      throw new AppError('Live tracking is not active for this job.', 409, 'TRACKING_NOT_ACTIVE')
    }

    const result = await LocationService.writeTrackingBatch({ tradieId, jobId, points, session })

    return {
      success: true,
      data: { recorded: points.length, etaSeconds: result.etaSeconds },
    }
  })
}
