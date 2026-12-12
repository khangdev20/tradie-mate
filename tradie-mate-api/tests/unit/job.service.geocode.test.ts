import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ values: vi.fn(), geocode: vi.fn() }))

vi.mock('../../src/config/db', () => ({
  db: {
    insert: () => ({
      values: (row: unknown) => {
        mocks.values(row)
        return { returning: async () => [{ id: 'job-1', status: 'UPCOMING', ...(row as object) }] }
      },
    }),
  },
}))
vi.mock('../../src/services/mapbox.service', () => ({ MapboxService: { geocodeAddress: mocks.geocode } }))
vi.mock('../../src/services/partner-webhook.service', () => ({ PartnerWebhookService: { enqueue: async () => 0 } }))

import { JobService } from '../../src/services/job.service'

const input = { title: 'Fix tap', address: '1 Nowhere St', scheduledAt: new Date().toISOString() } as any

describe('JobService.createJob stores no made-up coordinates', () => {
  beforeEach(() => {
    mocks.values.mockReset()
    mocks.geocode.mockReset()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('stores null lat/lng when the address cannot be geocoded', async () => {
    mocks.geocode.mockResolvedValue(null)
    await JobService.createJob('tradie-1', input, 'org-1')
    expect(mocks.values).toHaveBeenCalledWith(expect.objectContaining({ lat: null, lng: null }))
  })

  it('stores null lat/lng when geocoding throws', async () => {
    mocks.geocode.mockRejectedValue(new Error('db down'))
    await JobService.createJob('tradie-1', input, 'org-1')
    expect(mocks.values).toHaveBeenCalledWith(expect.objectContaining({ lat: null, lng: null }))
  })

  it('stores the geocoded point when there is one', async () => {
    mocks.geocode.mockResolvedValue({ formattedAddress: 'x', latitude: -27.47, longitude: 153.02, confidence: 90 })
    await JobService.createJob('tradie-1', input, 'org-1')
    expect(mocks.values).toHaveBeenCalledWith(expect.objectContaining({ lat: '-27.47', lng: '153.02' }))
  })
})
