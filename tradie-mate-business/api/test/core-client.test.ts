import { afterEach, describe, expect, it, vi } from 'vitest'
import { createCoreClient, CoreHttpError } from '../src/clients/core-client'

const ORG = '00000000-0000-4000-8000-0000000000aa'
const TOKEN = 's'.repeat(40)

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

afterEach(() => vi.unstubAllGlobals())

describe('core client facade methods', () => {
  it('unwraps { success, data } and builds query strings without empty values', async () => {
    const fetchMock = vi.fn(async () => json({ success: true, data: { items: [], nextCursor: null } }))
    vi.stubGlobal('fetch', fetchMock)
    const core = createCoreClient('http://core.test/', TOKEN)

    const page = await core.listInvoices(ORG, { status: 'PAID', limit: 10, cursor: undefined })
    expect(page).toEqual({ items: [], nextCursor: null })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`http://core.test/internal/orgs/${ORG}/payments/invoices?status=PAID&limit=10`)
    expect((init.headers as Record<string, string>).authorization).toBe(`Bearer ${TOKEN}`)
  })

  it('reads a customer\'s history from the customers group (ADR-0042 B1)', async () => {
    const fetchMock = vi.fn(async () => json({ success: true, data: { items: [], nextCursor: null } }))
    vi.stubGlobal('fetch', fetchMock)
    const core = createCoreClient('http://core.test', TOKEN)
    const customer = '00000000-0000-4000-8000-0000000000c1'
    await expect(core.listCustomerJobs(ORG, customer, { limit: 5 })).resolves.toEqual({ items: [], nextCursor: null })
    const [url] = fetchMock.mock.calls[0] as unknown as [string]
    expect(url).toBe(`http://core.test/internal/orgs/${ORG}/customers/${customer}/jobs?limit=5`)
  })

  it('retries a GET once after a network failure', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(json({ success: true, data: { owedCents: 5 } }))
    vi.stubGlobal('fetch', fetchMock)
    const core = createCoreClient('http://core.test', TOKEN)
    await expect(core.getPaymentsSummary(ORG)).resolves.toEqual({ owedCents: 5 })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('gives up after the single retry', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('fetch failed'))
    vi.stubGlobal('fetch', fetchMock)
    const core = createCoreClient('http://core.test', TOKEN)
    await expect(core.getOverview(ORG)).rejects.toThrow()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('does not retry on an HTTP error response', async () => {
    const fetchMock = vi.fn(async () => json({ success: false, error: { code: 'CUSTOMER_NOT_FOUND', message: 'nope' } }, 404))
    vi.stubGlobal('fetch', fetchMock)
    const core = createCoreClient('http://core.test', TOKEN)
    const err = await core.getCustomer(ORG, 'c1').catch((e) => e)
    expect(err).toBeInstanceOf(CoreHttpError)
    expect(err).toMatchObject({ status: 404, code: 'CUSTOMER_NOT_FOUND' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('sends Idempotency-Key and actor headers on PUT/POST writes and never retries them', async () => {
    const fetchMock = vi.fn(async () => json({ success: true, data: { ok: true } }))
    vi.stubGlobal('fetch', fetchMock)
    const core = createCoreClient('http://core.test', TOKEN)

    await core.updateCustomerNotes(ORG, 'c1', 'note', 'key-1', { actorProfileId: 'p1', requestId: 'r1' })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`http://core.test/internal/orgs/${ORG}/customers/c1/notes`)
    expect(init.method).toBe('PUT')
    expect(init.headers).toMatchObject({ 'idempotency-key': 'key-1', 'x-actor-profile-id': 'p1', 'x-request-id': 'r1' })
    expect(JSON.parse(init.body as string)).toEqual({ notes: 'note' })

    await core.nudgeQuotes(ORG, 'key-2')
    const [, postInit] = fetchMock.mock.calls[1] as unknown as [string, RequestInit]
    expect(postInit.method).toBe('POST')
    expect(postInit.headers).toMatchObject({ 'idempotency-key': 'key-2' })

    fetchMock.mockRejectedValue(new TypeError('fetch failed'))
    await expect(core.replyToReview(ORG, 'r', 'ok', 'key-3')).rejects.toThrow()
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('switchProfile uses the caller credential, not the service token', async () => {
    const fetchMock = vi.fn(async () => json({ activeProfile: { id: 'p2', orgId: 'o2', orgName: 'Other', role: 'owner' } }))
    vi.stubGlobal('fetch', fetchMock)
    const core = createCoreClient('http://core.test', TOKEN)

    await core.switchProfile({ kind: 'bearer', credential: 'user-token', profileId: 'p2' })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('http://core.test/auth/profile')
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer user-token')
    expect(JSON.stringify(init.headers)).not.toContain(TOKEN)

    await core.switchProfile({ kind: 'cookie', credential: 'better-auth.session_token=abc', profileId: 'p2' })
    const [, cookieInit] = fetchMock.mock.calls[1] as unknown as [string, RequestInit]
    expect((cookieInit.headers as Record<string, string>).cookie).toBe('better-auth.session_token=abc')
    expect((cookieInit.headers as Record<string, string>).authorization).toBeUndefined()
  })

  it('reads plain-string public auth errors', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'Profile access ended', code: 'PROFILE_ENDED' }, 403)))
    const core = createCoreClient('http://core.test', TOKEN)
    await expect(core.switchProfile({ kind: 'cookie', credential: 'a=b', profileId: 'p' })).rejects.toMatchObject({
      status: 403, code: 'PROFILE_ENDED',
    })
  })
})
