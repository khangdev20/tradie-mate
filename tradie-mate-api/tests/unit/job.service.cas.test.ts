import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  selectLimit: vi.fn(),
  updateReturning: vi.fn(),
  enqueue: vi.fn().mockResolvedValue(0),
}))

vi.mock('../../src/config/db', () => ({
  db: {
    select: () => ({
      from: () => ({
        leftJoin: () => ({
          where: () => ({
            limit: mocks.selectLimit,
          }),
        }),
      }),
    }),
    update: () => ({
      set: () => ({
        where: () => ({
          returning: mocks.updateReturning,
        }),
      }),
    }),
  },
}))

vi.mock('../../src/services/partner-webhook.service', () => ({
  PartnerWebhookService: { enqueue: mocks.enqueue },
}))

vi.mock('../../src/services/mapbox.service', () => ({
  MapboxService: { geocodeAddress: async () => ({ latitude: 0, longitude: 0 }) },
}))

import { JobService } from '../../src/services/job.service'
import { AppError } from '../../src/utils/errors'

describe('JobService.transitionStatus optimistic CAS', () => {
  beforeEach(() => {
    mocks.selectLimit.mockReset()
    mocks.updateReturning.mockReset()
    mocks.enqueue.mockClear()
  })

  it('returns 409 JOB_VERSION_CONFLICT when the compare-and-swap updates zero rows', async () => {
    mocks.selectLimit.mockResolvedValue([{
      job: {
        id: '11111111-1111-1111-1111-111111111111',
        orgId: '22222222-2222-2222-2222-222222222222',
        status: 'UPCOMING',
        version: 3,
        customerId: null,
      },
      customer: null,
    }])
    mocks.updateReturning.mockResolvedValue([])

    await expect(JobService.transitionStatus(
      '11111111-1111-1111-1111-111111111111',
      '22222222-2222-2222-2222-222222222222',
      'COMMUTING',
    )).rejects.toMatchObject({
      statusCode: 409,
      code: 'JOB_VERSION_CONFLICT',
    } satisfies Partial<AppError>)
  })

  it('increments version and enqueues job.completed on successful COMPLETED transition', async () => {
    mocks.selectLimit.mockResolvedValue([{
      job: {
        id: '11111111-1111-1111-1111-111111111111',
        orgId: '22222222-2222-2222-2222-222222222222',
        status: 'IN_PROGRESS',
        version: 1,
        customerId: null,
      },
      customer: null,
    }])
    mocks.updateReturning.mockResolvedValue([{
      id: '11111111-1111-1111-1111-111111111111',
      status: 'COMPLETED',
      version: 2,
    }])

    const updated = await JobService.transitionStatus(
      '11111111-1111-1111-1111-111111111111',
      '22222222-2222-2222-2222-222222222222',
      'COMPLETED',
    )
    expect(updated.version).toBe(2)
    expect(mocks.enqueue).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      type: 'job.completed',
    }))
  })
})
