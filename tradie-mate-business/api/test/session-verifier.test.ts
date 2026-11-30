import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSessionVerifier } from '../src/clients/session-verifier'

const credential = { kind: 'cookie' as const, credential: 'local-fixture-cookie' }
const endpoint = 'https://core.example.test/internal/sessions/resolve'
const secret = 'local-test-service-token'
const ids = {
  accountId: '679b9390-f922-4ffc-8ae6-8c9a9ad9710a',
  profileId: '03cbc38e-ab9b-4a94-81d6-cc6b505287a7',
  orgId: 'd739b511-0b42-47c5-bc41-e98718704525',
}
let fetcher: ReturnType<typeof vi.fn>

function sessionResponse(expiresIn = 60_000, role = 'owner', changed = false) {
  return Response.json({
    success: true,
    data: { ...ids, role, expiresAt: new Date(Date.now() + expiresIn).toISOString() },
  }, { headers: changed ? { 'X-Profile-Changed': '1' } : {} })
}

beforeEach(() => {
  fetcher = vi.fn()
  vi.stubGlobal('fetch', fetcher)
  vi.useFakeTimers()
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('Business profile resolver', () => {
  it('uses a bounded read TTL, a fresh lookup for bootstrap and writes, and clears cache on failure', async () => {
    const verifier = createSessionVerifier('https://core.example.test/', secret)
    fetcher.mockImplementation(async () => sessionResponse())
    expect((await verifier.verify(credential, { fresh: false })).outcome).toBe('verified')
    expect(fetcher).toHaveBeenCalledWith(endpoint, expect.objectContaining({
      method: 'POST', body: JSON.stringify(credential), redirect: 'error',
      headers: expect.objectContaining({ authorization: `Bearer ${secret}` }),
    }))
    vi.advanceTimersByTime(29_999)
    await verifier.verify(credential, { fresh: false })
    expect(fetcher).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1)
    await verifier.verify(credential, { fresh: false })
    expect(fetcher).toHaveBeenCalledTimes(2)
    fetcher.mockRejectedValue(new Error('Core unavailable'))
    expect((await verifier.verify(credential, { fresh: true })).outcome).toBe('unavailable')
    expect((await verifier.verify(credential, { fresh: false })).outcome).toBe('unavailable')
    expect(fetcher).toHaveBeenCalledTimes(4)
  })

  it('does not cache beyond expiry or reuse a response that changed the profile', async () => {
    const verifier = createSessionVerifier('https://core.example.test', secret)
    fetcher.mockResolvedValueOnce(sessionResponse(1_000))
    await verifier.verify(credential, { fresh: false })
    vi.advanceTimersByTime(1_000)
    fetcher.mockResolvedValueOnce(sessionResponse(60_000, 'manager', true))
    expect(await verifier.verify(credential, { fresh: false })).toMatchObject({ outcome: 'verified', profileChanged: true })
    fetcher.mockResolvedValueOnce(sessionResponse(0))
    expect((await verifier.verify(credential, { fresh: false })).outcome).toBe('invalid')
    expect(fetcher).toHaveBeenCalledTimes(3)
  })

  it('denies unknown roles and distinguishes credential refusal from resolver setup errors', async () => {
    const verifier = createSessionVerifier('https://core.example.test', secret)
    fetcher.mockResolvedValueOnce(sessionResponse(60_000, 'superuser'))
    expect((await verifier.verify(credential, { fresh: true })).outcome).toBe('unavailable')
    fetcher.mockResolvedValueOnce(Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 }))
    expect((await verifier.verify(credential, { fresh: true })).outcome).toBe('invalid')
    fetcher.mockResolvedValueOnce(Response.json({ error: { code: 'PROFILE_ENDED' } }, { status: 403 }))
    expect((await verifier.verify(credential, { fresh: true })).outcome).toBe('forbidden')
    fetcher.mockResolvedValueOnce(Response.json({ error: { code: 'UNAUTHORIZED', reason: 'INVALID_SERVICE_TOKEN' } }, { status: 401 }))
    expect((await verifier.verify(credential, { fresh: true })).outcome).toBe('unavailable')
  })
})
