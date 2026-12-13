import Fastify from 'fastify'
import cors from '@fastify/cors'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { CREDENTIALED_WEB_PATHS, corsModeForUrl, corsOptionsForUrl } from '../../src/utils/cors-policy'

const WEB = 'https://tradiemate.com.au'
const PANEL = 'https://business.tradiemate.com.au'
const origins = [WEB, PANEL]

describe('corsModeForUrl (ADR-0056 credentialed web allow-list)', () => {
  it('keeps the allow-list to the sign-up wizard paths', () => {
    expect(CREDENTIALED_WEB_PATHS).toEqual([
      '/api/v1/onboarding/',
      '/api/v1/documents/upload',
      '/api/v1/earnings/connect-onboarding',
    ])
  })

  it.each([
    '/api/v1/onboarding/status',
    '/api/v1/onboarding/profile',
    '/api/v1/onboarding/abn/validate',
    '/api/v1/onboarding/status?x=1',
    '/api/v1/documents/upload',
    '/api/v1/documents/upload?draft=1',
    '/api/v1/earnings/connect-onboarding',
  ])('gives credentialed web CORS to %s', (url) => {
    expect(corsModeForUrl(url)).toBe('credentialed-web')
  })

  it.each([
    '/api/v1/onboarding',
    '/api/v1/documents',
    '/api/v1/documents/presign',
    '/api/v1/documents/upload-extra',
    '/api/v1/documents/abc/file',
    '/api/v1/earnings/connect-onboarding/x',
    '/api/v1/earnings/payouts',
    '/api/v1/jobs',
    '/onboarding/status',
    '/documents/upload',
    '/api/v1/maps/geocode?next=/api/v1/onboarding/status',
    '/health',
  ])('keeps %s public', (url) => {
    expect(corsModeForUrl(url)).toBe('public')
  })

  it('keeps Better Auth on browser-auth', () => {
    expect(corsModeForUrl('/api/auth/phone-number/send-otp')).toBe('browser-auth')
  })

  it('maps modes to the expected options', () => {
    expect(corsOptionsForUrl('/api/v1/jobs', origins)).toEqual({ origin: '*' })
    expect(corsOptionsForUrl('/api/auth/get-session', origins)).toMatchObject({ origin: origins, credentials: true })
    expect(corsOptionsForUrl('/api/v1/onboarding/status', origins)).toEqual({
      origin: origins,
      credentials: true,
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type'],
      exposedHeaders: ['Retry-After'],
    })
  })
})

describe('CORS delegator wiring', () => {
  const app = Fastify()

  beforeAll(async () => {
    await app.register(cors, { delegator: (request, callback) => callback(null, corsOptionsForUrl(request.url, origins)) })
    app.post('/api/v1/onboarding/profile', async () => ({ ok: true }))
    app.get('/api/v1/jobs', async () => ({ ok: true }))
    await app.ready()
  })
  afterAll(() => app.close())

  it('answers a preflight from the web origin with credentials and Content-Type', async () => {
    const res = await app.inject({
      method: 'OPTIONS',
      url: '/api/v1/onboarding/profile',
      headers: { origin: WEB, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' },
    })
    expect(res.statusCode).toBe(204)
    expect(res.headers['access-control-allow-origin']).toBe(WEB)
    expect(res.headers['access-control-allow-credentials']).toBe('true')
    expect(String(res.headers['access-control-allow-headers'])).toContain('Content-Type')
    expect(String(res.headers['access-control-allow-methods'])).toContain('POST')
  })

  it('does not allow an unknown origin on a credentialed path', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/onboarding/profile',
      headers: { origin: 'https://evil.example' },
    })
    // @fastify/cors still sends Allow-Credentials; without Allow-Origin the browser blocks the read.
    expect(res.headers['access-control-allow-origin']).toBeUndefined()
  })

  it('keeps other paths on origin * without credentials', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/jobs', headers: { origin: WEB } })
    expect(res.headers['access-control-allow-origin']).toBe('*')
    expect(res.headers['access-control-allow-credentials']).toBeUndefined()
  })
})
