import { describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ jobRows: [] as Record<string, unknown>[], geocode: vi.fn() }))

vi.mock('@tradiemate/contracts/tenant-db', () => ({ withTenant: (_org: string, fn: () => unknown) => fn() }))
vi.mock('../../src/services/mapbox.service', () => ({ MapboxService: { geocodeAddress: mocks.geocode } }))
vi.mock('../../src/services/internal-audit.service', () => ({ InternalAuditService: { write: async () => undefined } }))
vi.mock('../../src/config/db', async () => {
  const { jobs } = await import('../../src/db/schema/jobs')
  const select: any = () => {
    const chain: any = { from: () => chain, where: () => chain, orderBy: () => chain, limit: async () => [] }
    return chain
  }
  const tx = {
    select,
    execute: async () => undefined,
    insert: (table: unknown) => ({
      values: (row: Record<string, unknown>) => {
        if (table === jobs) mocks.jobRows.push(row)
        return { returning: async () => [{ id: table === jobs ? 'job-1' : 'customer-1' }] }
      },
    }),
    update: () => ({ set: () => ({ where: async () => undefined }) }),
  }
  return { db: { select, transaction: (cb: (t: typeof tx) => unknown) => cb(tx) } }
})

import { JobFromEnquiryService } from '../../src/services/job-from-enquiry.service'

describe('JobFromEnquiryService stores no made-up coordinates', () => {
  it('stores null lat/lng when the suburb cannot be geocoded', async () => {
    mocks.geocode.mockResolvedValue(null)
    await JobFromEnquiryService.create({ orgId: 'org-1', ownerId: 'tradie-1' } as any, {
      enquiryId: 'enq-1', customerName: 'Sam', customerPhone: '0400 111 222', message: 'Leaking tap',
      suburb: 'Nowhereville', photoKeys: [],
    } as any)
    expect(mocks.jobRows[0]).toMatchObject({ lat: null, lng: null })
  })
})
