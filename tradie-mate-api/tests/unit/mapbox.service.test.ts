import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ cached: [] as unknown[], insertValues: vi.fn() }))

vi.mock('../../src/config/db', () => {
  const chain: any = { from: () => chain, where: () => chain, limit: () => Promise.resolve(mocks.cached) }
  return {
    db: {
      select: () => chain,
      insert: () => ({ values: mocks.insertValues }),
    },
  }
})

import { MapboxService } from '../../src/services/mapbox.service'

const BRISBANE = { latitude: -27.4698, longitude: 153.0251 }
const SOUTHBANK = { latitude: -27.4810, longitude: 153.0230 }

function respond(body: unknown, ok = true) {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body })))
}

describe('MapboxService never invents locations or routes', () => {
  beforeEach(() => {
    mocks.cached = []
    mocks.insertValues.mockReset().mockResolvedValue(undefined)
    vi.stubEnv('MAPBOX_SECRET_TOKEN', '')
    vi.stubEnv('MAPBOX_PUBLIC_TOKEN', '')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  describe('geocodeAddress', () => {
    it('returns null without a Mapbox token and caches nothing', async () => {
      await expect(MapboxService.geocodeAddress('1 Nowhere St')).resolves.toBeNull()
      expect(mocks.insertValues).not.toHaveBeenCalled()
    })

    it('returns null when the Mapbox call fails', async () => {
      vi.stubEnv('MAPBOX_SECRET_TOKEN', 'sk.test')
      vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('ECONNRESET') }))
      await expect(MapboxService.geocodeAddress('1 Nowhere St')).resolves.toBeNull()
      expect(mocks.insertValues).not.toHaveBeenCalled()
    })

    it('returns null when Mapbox answers with an error status', async () => {
      vi.stubEnv('MAPBOX_SECRET_TOKEN', 'sk.test')
      respond({ message: 'Not Authorized - Invalid Token' }, false)
      await expect(MapboxService.geocodeAddress('1 Nowhere St')).resolves.toBeNull()
    })

    it('returns null when Mapbox finds no match', async () => {
      vi.stubEnv('MAPBOX_SECRET_TOKEN', 'sk.test')
      respond({ features: [] })
      await expect(MapboxService.geocodeAddress('1 Nowhere St')).resolves.toBeNull()
      expect(mocks.insertValues).not.toHaveBeenCalled()
    })

    it('returns and caches a real match', async () => {
      vi.stubEnv('MAPBOX_SECRET_TOKEN', 'sk.test')
      respond({ features: [{ id: 'address.1', place_name: '1 Real St, Brisbane', center: [153.02, -27.47], relevance: 0.93 }] })
      await expect(MapboxService.geocodeAddress('1 Real St')).resolves.toEqual({
        formattedAddress: '1 Real St, Brisbane', latitude: -27.47, longitude: 153.02, confidence: 93,
      })
      expect(mocks.insertValues).toHaveBeenCalledTimes(1)
    })

    it('ignores a cached placeholder written by the old Brisbane fallback', async () => {
      mocks.cached = [{
        formattedAddress: '1 Nowhere St', latitudeMicro: -27469800, longitudeMicro: 153025100,
        confidence: 100, providerPlaceId: 'mock_place_id',
      }]
      await expect(MapboxService.geocodeAddress('1 Nowhere St')).resolves.toBeNull()
    })
  })

  describe('getDrivingRoute', () => {
    it('returns null without a Mapbox token and caches nothing', async () => {
      await expect(MapboxService.getDrivingRoute(BRISBANE, SOUTHBANK)).resolves.toBeNull()
      expect(mocks.insertValues).not.toHaveBeenCalled()
    })

    it('returns null when the Mapbox call fails', async () => {
      vi.stubEnv('MAPBOX_SECRET_TOKEN', 'sk.test')
      vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('ECONNRESET') }))
      await expect(MapboxService.getDrivingRoute(BRISBANE, SOUTHBANK)).resolves.toBeNull()
      expect(mocks.insertValues).not.toHaveBeenCalled()
    })

    it('returns null when Mapbox has no route', async () => {
      vi.stubEnv('MAPBOX_SECRET_TOKEN', 'sk.test')
      respond({ routes: [], code: 'NoRoute' })
      await expect(MapboxService.getDrivingRoute(BRISBANE, SOUTHBANK)).resolves.toBeNull()
    })

    it('returns and caches a real route', async () => {
      vi.stubEnv('MAPBOX_SECRET_TOKEN', 'sk.test')
      respond({ routes: [{ distance: 2100.4, duration: 420.6, geometry: 'abc' }] })
      const route = await MapboxService.getDrivingRoute(BRISBANE, SOUTHBANK)
      expect(route).toMatchObject({ distanceMeters: 2100, durationSeconds: 421, trafficDurationSeconds: 421, polyline: 'abc' })
      expect(mocks.insertValues).toHaveBeenCalledTimes(1)
    })
  })
})
