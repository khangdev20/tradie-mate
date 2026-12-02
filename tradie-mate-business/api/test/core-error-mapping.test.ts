import { describe, expect, it } from 'vitest'
import { mapCoreFailure } from '../src/errors'
import { CoreHttpError } from '../src/clients/core-client'

describe('mapCoreFailure', () => {
  it('maps timeout to CORE_UNAVAILABLE', () => {
    const err = new Error('The operation was aborted due to timeout')
    err.name = 'TimeoutError'
    expect(mapCoreFailure(err).code).toBe('CORE_UNAVAILABLE')
    expect(mapCoreFailure(err).statusCode).toBe(502)
  })

  it('maps core 401/403 to CORE_AUTH', () => {
    expect(mapCoreFailure(new CoreHttpError(401, 'nope')).code).toBe('CORE_AUTH')
    expect(mapCoreFailure(new CoreHttpError(403, 'nope')).code).toBe('CORE_AUTH')
  })

  it('passes core 409 through as CONFLICT', () => {
    const err = mapCoreFailure(new CoreHttpError(409, 'conflict', 'SMS_QUIET_HOURS', { retryAfter: 60 }))
    expect(err.code).toBe('CONFLICT')
    expect(err.statusCode).toBe(409)
    expect(err.details).toEqual({ retryAfter: 60 })
  })

  it('maps core 5xx to CORE_UNAVAILABLE', () => {
    expect(mapCoreFailure(new CoreHttpError(503, 'down')).code).toBe('CORE_UNAVAILABLE')
  })
})
