import Fastify from 'fastify'
import type { FastifyRequest } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ geocode: vi.fn(), route: vi.fn() }))

vi.mock('../../src/config/db', () => ({ db: {} }))
vi.mock('../../src/middleware/auth.middleware', () => ({
  requireAuth: async (request: FastifyRequest) => {
    request.tradie = { id: 'tradie-1' } as FastifyRequest['tradie']
  },
  requireOnboarded: async () => undefined,
}))
vi.mock('../../src/services/mapbox.service', () => ({
  MapboxService: { geocodeAddress: mocks.geocode, getDrivingRoute: mocks.route },
}))
vi.mock('../../src/services/location.service', () => ({ LocationService: {} }))

import { mapRoutes } from '../../src/routes/maps'
import { setupErrorHandler } from '../../src/utils/errors'

describe('map routes report missing data instead of inventing it', () => {
  const app = Fastify()
  const origin = { latitude: -27.4698, longitude: 153.0251 }
  const destination = { latitude: -27.481, longitude: 153.023 }

  beforeAll(async () => {
    setupErrorHandler(app)
    await app.register(mapRoutes, { prefix: '/maps' })
    await app.ready()
  })
  beforeEach(() => {
    mocks.geocode.mockReset()
    mocks.route.mockReset()
  })
  afterAll(() => app.close())

  it('POST /maps/geocode answers 404 GEOCODE_NOT_FOUND when there is no real match', async () => {
    mocks.geocode.mockResolvedValue(null)
    const res = await app.inject({ method: 'POST', url: '/maps/geocode', payload: { address: '1 Nowhere St' } })
    expect(res.statusCode).toBe(404)
    expect(res.json().error.code).toBe('GEOCODE_NOT_FOUND')
  })

  it('POST /maps/route answers 503 ROUTE_UNAVAILABLE when no real route is available', async () => {
    mocks.route.mockResolvedValue(null)
    const res = await app.inject({ method: 'POST', url: '/maps/route', payload: { origin, destination } })
    expect(res.statusCode).toBe(503)
    expect(res.json().error.code).toBe('ROUTE_UNAVAILABLE')
  })

  it('POST /maps/route returns the real route', async () => {
    mocks.route.mockResolvedValue({ distanceMeters: 2100, durationSeconds: 421, trafficDurationSeconds: 421, polyline: 'abc' })
    const res = await app.inject({ method: 'POST', url: '/maps/route', payload: { origin, destination } })
    expect(res.statusCode).toBe(200)
    expect(res.json().data.polyline).toBe('abc')
  })
})
