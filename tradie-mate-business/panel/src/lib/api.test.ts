import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { PanelApiError, request } from './api'

function respond(body: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => body } as unknown as Response
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('request schema parsing', () => {
  it('returns parsed data on success', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respond({ id: 'a', count: 2 })))
    const schema = z.object({ id: z.string(), count: z.number() })
    const out = await request('/v1/thing', undefined, { schema })
    expect(out).toEqual({ id: 'a', count: 2 })
  })

  it('throws SCHEMA_MISMATCH with schema path only, never the data', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respond({ id: 'a', count: 'two', secret: 'phone-0412' })))
    const schema = z.object({ id: z.string(), count: z.number() })
    await expect(request('/v1/thing', undefined, { schema })).rejects.toMatchObject({
      code: 'SCHEMA_MISMATCH',
      status: 502,
    })
    try {
      await request('/v1/thing', undefined, { schema })
    } catch (err) {
      const e = err as PanelApiError
      expect(JSON.stringify(e.details)).toContain('count')
      expect(JSON.stringify(e.details)).not.toContain('phone-0412')
      expect(e.message).not.toContain('phone-0412')
    }
  })
})

describe('request headers', () => {
  it('sets Idempotency-Key and If-Match when provided', async () => {
    const fetchMock = vi.fn(async (): Promise<Response> => respond({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)
    await request('/v1/thing', { method: 'POST', body: '{}' }, { idempotencyKey: 'key-1', ifMatch: 'v3' })
    expect(fetchMock).toHaveBeenCalled()
    const init = (fetchMock.mock.calls[0] as unknown as [unknown, RequestInit])[1]
    const headers = new Headers(init.headers)
    expect(headers.get('Idempotency-Key')).toBe('key-1')
    expect(headers.get('If-Match')).toBe('v3')
    expect(headers.get('Content-Type')).toBe('application/json')
  })
})

describe('request errors', () => {
  it('propagates code and details from the error body', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respond({ error: 'Plan missing', code: 'PLAN_MISSING', details: { plan: 'website' } }, false, 402)))
    await expect(request('/v1/thing')).rejects.toMatchObject({
      status: 402,
      code: 'PLAN_MISSING',
      details: { plan: 'website' },
    })
  })

  it('maps network failure to 503', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    await expect(request('/v1/thing')).rejects.toMatchObject({ status: 503 })
  })
})