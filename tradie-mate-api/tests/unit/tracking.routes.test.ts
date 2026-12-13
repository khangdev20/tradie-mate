import Fastify from 'fastify'
import type { FastifyRequest } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { queryChain } from '../helpers/query-chain'

const mocks = vi.hoisted(() => ({
  select: vi.fn(),
  update: vi.fn(),
  insert: vi.fn(),
  firestoreGet: vi.fn(),
  firestoreSet: vi.fn(),
  route: vi.fn(),
}))

vi.mock('../../src/config/db', () => ({
  db: { select: mocks.select, update: mocks.update, insert: mocks.insert },
}))
vi.mock('../../src/config/firebase', () => ({
  firestore: {
    collection: () => ({ doc: () => ({ get: mocks.firestoreGet, set: mocks.firestoreSet }) }),
  },
}))
vi.mock('../../src/middleware/auth.middleware', () => ({
  requireAuth: async (request: FastifyRequest) => {
    request.tradie = { id: 'tradie-1' } as FastifyRequest['tradie']
  },
  requireOnboarded: async () => undefined,
}))
vi.mock('../../src/services/mapbox.service', () => ({
  MapboxService: { geocodeAddress: vi.fn(), getDrivingRoute: mocks.route },
}))
vi.mock('../../src/services/tenant-routing.service', () => ({
  trackingOrg: async (token: string) => (token === 'missing' ? null : '11111111-1111-4111-8111-111111111111'),
}))
vi.mock('@tradiemate/contracts/tenant-db', () => ({ bindTenant: () => undefined }))

import { mapRoutes } from '../../src/routes/maps'
import { publicRoutes } from '../../src/routes/public'
import { LocationService, ETA_REFRESH_MS } from '../../src/services/location.service'
import { activeTrackingUrl, trackingUrlFor } from '../../src/utils/tracking-link'
import { setupErrorHandler } from '../../src/utils/errors'

const JOB_ID = '22222222-2222-4222-8222-222222222222'
const point = { lat: -27.4698, lng: 153.0251, recorded_at: '2026-12-13T00:00:00.000Z' }

const job = (overrides: Record<string, unknown> = {}) => ({
  id: JOB_ID,
  title: 'Fix leaking tap',
  status: 'COMMUTING',
  trackingTokenExpiresAt: new Date(Date.now() + 3_600_000),
  tradieId: 'tradie-1',
  lat: '-27.4810000',
  lng: '153.0230000',
  arrivedAt: null,
  ...overrides,
})
const tradie = { firstName: 'Dave', lastName: 'Plumber', vehicleColor: 'White', vehicleMake: 'Hilux', vehiclePlate: 'ABC123' }
const session = (overrides: Record<string, unknown> = {}) => ({
  jobId: JOB_ID,
  tradieId: 'tradie-1',
  isActive: true,
  currentLat: '-27.4698000',
  currentLng: '153.0251000',
  lastPingAt: new Date(),
  etaMinutes: 7,
  etaCalculatedAt: new Date(),
  distanceRemainingKm: '2.10',
  ...overrides,
})

function selects(...results: unknown[][]) {
  for (const result of results) mocks.select.mockReturnValueOnce(queryChain(result))
}

describe('customer live tracking (ADR-0055)', () => {
  const app = Fastify()

  beforeAll(async () => {
    setupErrorHandler(app)
    await app.register(mapRoutes, { prefix: '/maps' })
    await app.register(publicRoutes, { prefix: '/public' })
    await app.ready()
  })
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.select.mockReset()
    mocks.update.mockReturnValue(queryChain(undefined))
    mocks.insert.mockReturnValue(queryChain(undefined))
    mocks.firestoreSet.mockResolvedValue(undefined)
    mocks.firestoreGet.mockRejectedValue(new Error('no firestore in tests'))
  })
  afterAll(() => app.close())

  describe('POST /maps/location-batch', () => {
    it('rejects points without valid coordinates', async () => {
      const res = await app.inject({
        method: 'POST', url: '/maps/location-batch',
        payload: { jobId: JOB_ID, points: [{ lat: 'x', lng: 200, recorded_at: point.recorded_at }] },
      })
      expect(res.statusCode).toBe(400)
      expect(res.json().error.code).toBe('VALIDATION_ERROR')
    })

    it('answers 409 TRACKING_NOT_ACTIVE when the caller has no active session for the job', async () => {
      selects([])
      const res = await app.inject({ method: 'POST', url: '/maps/location-batch', payload: { jobId: JOB_ID, points: [point] } })
      expect(res.statusCode).toBe(409)
      expect(res.json().error.code).toBe('TRACKING_NOT_ACTIVE')
      expect(mocks.firestoreSet).not.toHaveBeenCalled()
      expect(mocks.update).not.toHaveBeenCalled()
    })

    it('stores the position and computes the ETA on the server when it is due', async () => {
      selects([session({ etaCalculatedAt: null })], [{ lat: '-27.4810000', lng: '153.0230000' }])
      mocks.route.mockResolvedValue({ distanceMeters: 2100, durationSeconds: 421, trafficDurationSeconds: 500, polyline: 'abc' })

      const res = await app.inject({ method: 'POST', url: '/maps/location-batch', payload: { jobId: JOB_ID, points: [point] } })

      expect(res.statusCode).toBe(200)
      expect(res.json().data).toEqual({ recorded: 1, etaSeconds: 421 })
      expect(mocks.route).toHaveBeenCalledWith(
        { latitude: point.lat, longitude: point.lng },
        { latitude: -27.481, longitude: 153.023 },
      )
      expect(mocks.firestoreSet).toHaveBeenCalledWith(
        expect.objectContaining({ latitude: point.lat, etaSeconds: 421, distanceRemainingMeters: 2100, routePolyline: 'abc' }),
        { merge: true },
      )
    })

    it('still succeeds when Firestore is down', async () => {
      selects([session()])
      mocks.firestoreSet.mockRejectedValue(new Error('unavailable'))
      const res = await app.inject({ method: 'POST', url: '/maps/location-batch', payload: { jobId: JOB_ID, points: [point] } })
      expect(res.statusCode).toBe(200)
    })
  })

  describe('LocationService ETA throttle', () => {
    it('skips Mapbox when the last ETA is fresher than the refresh window', async () => {
      const now = new Date()
      await LocationService.writeTrackingBatch({
        tradieId: 'tradie-1', jobId: JOB_ID, points: [point],
        session: { etaCalculatedAt: new Date(now.getTime() - ETA_REFRESH_MS / 2) }, now,
      })
      expect(mocks.route).not.toHaveBeenCalled()
      expect(mocks.select).not.toHaveBeenCalled()
    })
  })

  describe('GET /public/track/:token', () => {
    it('shares the live position, ETA and destination while commuting (Postgres fallback)', async () => {
      selects([job()], [tradie], [session()])
      const res = await app.inject({ method: 'GET', url: '/public/track/token-1' })
      expect(res.statusCode).toBe(200)
      expect(res.json().data).toMatchObject({
        tradieFirstName: 'Dave',
        status: 'COMMUTING',
        isActive: true,
        isStale: false,
        latitude: -27.4698,
        longitude: 153.0251,
        etaSeconds: 420,
        distanceRemainingMeters: 2100,
        destination: { latitude: -27.481, longitude: 153.023 },
        plateDisplay: 'White · Hilux · ABC123',
      })
    })

    it('prefers a newer Firestore point', async () => {
      selects([job()], [tradie], [session({ lastPingAt: new Date(Date.now() - 30_000) })])
      mocks.firestoreGet.mockResolvedValue({
        exists: true,
        data: () => ({ latitude: -27.47, longitude: 153.03, etaSeconds: 300, routePolyline: 'poly', updatedAt: new Date().toISOString() }),
      })
      const res = await app.inject({ method: 'GET', url: '/public/track/token-1' })
      expect(res.json().data).toMatchObject({ latitude: -27.47, longitude: 153.03, etaSeconds: 300, routePolyline: 'poly' })
    })

    it('marks the position stale when no point arrived for over a minute', async () => {
      selects([job()], [tradie], [session({ lastPingAt: new Date(Date.now() - 120_000) })])
      const res = await app.inject({ method: 'GET', url: '/public/track/token-1' })
      expect(res.json().data.isStale).toBe(true)
    })

    it('waits for a first fix instead of reporting 0,0', async () => {
      selects([job()], [tradie], [session({ currentLat: null, currentLng: null, lastPingAt: null })])
      const res = await app.inject({ method: 'GET', url: '/public/track/token-1' })
      expect(res.json().data).toMatchObject({ isActive: true, latitude: null, longitude: null })
    })

    it('stops sharing the tradie position once they have arrived', async () => {
      selects([job({ status: 'ARRIVED', arrivedAt: new Date() })], [tradie], [session({ isActive: false })])
      const res = await app.inject({ method: 'GET', url: '/public/track/token-1' })
      expect(res.json().data).toMatchObject({
        status: 'ARRIVED', isActive: false, latitude: null, longitude: null, etaSeconds: null,
      })
      expect(mocks.firestoreGet).not.toHaveBeenCalled()
    })

    it('answers 410 for an expired link and 404 for an unknown one', async () => {
      selects([job({ trackingTokenExpiresAt: new Date(Date.now() - 1000) })])
      const expired = await app.inject({ method: 'GET', url: '/public/track/token-1' })
      expect(expired.statusCode).toBe(410)

      const missing = await app.inject({ method: 'GET', url: '/public/track/missing' })
      expect(missing.statusCode).toBe(404)
    })
  })

  describe('tracking links', () => {
    it('are built from WEB_APP_URL', () => {
      expect(trackingUrlFor('abc')).toBe(`${new URL(process.env.WEB_APP_URL!).origin}/track/abc`)
    })

    it('are only exposed while the token is unexpired', () => {
      const now = new Date()
      expect(activeTrackingUrl({ trackingToken: 'abc', trackingTokenExpiresAt: new Date(now.getTime() + 1000) }, now)).toContain('/track/abc')
      expect(activeTrackingUrl({ trackingToken: 'abc', trackingTokenExpiresAt: new Date(now.getTime() - 1000) }, now)).toBeNull()
      expect(activeTrackingUrl({ trackingToken: null, trackingTokenExpiresAt: null }, now)).toBeNull()
    })
  })
})
