import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildApp } from '../../src/app'
import { auth, authWebOrigins } from '../../src/config/auth'
import { requireAuth } from '../../src/middleware/auth.middleware'

const { memory, otpBudget, sendSms, selectTradie, updateTradie } = vi.hoisted(() => ({
  memory: { user: [] as any[], account: [] as any[], verification: [] as any[], session: [] as any[] },
  otpBudget: vi.fn(),
  sendSms: vi.fn(),
  selectTradie: vi.fn(),
  updateTradie: vi.fn(),
}))

vi.mock('better-auth/adapters/drizzle', async () => {
  const { memoryAdapter } = await import('better-auth/adapters/memory')
  return { drizzleAdapter: () => memoryAdapter(memory) }
})

vi.mock('../../src/config/db', () => ({
  db: {
    select: () => ({ from: () => ({ where: () => ({ limit: selectTradie }) }) }),
    update: () => ({ set: () => ({ where: updateTradie }) }),
    insert: () => ({ values: () => ({ onConflictDoNothing: async () => {} }) }),
  },
}))

vi.mock('../../src/utils/redis', () => ({ redis: { status: 'ready', eval: otpBudget, del: async () => 0 } }))
vi.mock('../../src/services/session-profile.service', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/services/session-profile.service')>()
  return {
    ...real,
    resolveSessionProfile: async () => ({
      activeProfile: { id: 'profile-test', orgId: '75e989c5-d401-45de-87b0-b05d935d9af9', role: 'owner' },
      changed: false,
    }),
  }
})
vi.mock('../../src/services/sms.service', () => ({ sendOtpSms: sendSms }))

const phone = '+61412000111'
const sampleTradie = { id: 'tradie-test', firstName: 'Sam', onboardingStatus: 'PHONE_VERIFIED', isActive: true }

let app: FastifyInstance

beforeAll(async () => {
  app = await buildApp()
  app.get('/test-auth-context', { preHandler: requireAuth }, async (request) => ({ accountId: request.user.id }))
  app.post('/test-auth-context', { preHandler: requireAuth }, async (request) => ({ accountId: request.user.id }))
})

afterAll(async () => { await app.close() })

beforeEach(() => {
  vi.resetAllMocks()
  Object.values(memory).forEach((table) => table.splice(0))
  selectTradie.mockResolvedValue([sampleTradie])
  otpBudget.mockResolvedValue(0)
  sendSms.mockResolvedValue(undefined)
})

function requestCode(url = '/auth/otp/send', number = phone) {
  return app.inject({
    method: 'POST', url,
    remoteAddress: '192.0.2.10',
    headers: { 'x-forwarded-for': '192.0.2.16', 'x-tradiemate-client-ip': '192.0.2.20' },
    payload: url.startsWith('/api/auth/') ? { phoneNumber: number } : { phone: number },
  })
}

describe('OTP delivery', () => {
  it('shares the same trusted client IP and normalized phone across the mobile, legacy and direct routes', async () => {
    expect((await requestCode()).statusCode).toBe(200)
    otpBudget.mockResolvedValue(30)

    const legacy = await requestCode('/auth/request-otp', '0412 000 111')
    const direct = await requestCode('/api/auth/phone-number/send-otp', '(0412) 000-111')
    for (const response of [legacy, direct]) {
      expect(response.statusCode).toBe(429)
      expect(response.headers['retry-after']).toBe('30')
      expect(response.json().code).toBe('RATE_LIMITED')
    }
    expect(legacy.headers.sunset).toMatch(/GMT$/)
    expect(otpBudget).toHaveBeenCalledTimes(3)
    const keys = otpBudget.mock.calls.map(([, , phoneKey, ipKey]) => [phoneKey, ipKey])
    expect(new Set(keys.map(JSON.stringify)).size).toBe(1)
    expect(keys[0][0]).not.toContain(phone)
    expect(keys[0][1]).toBe('auth:{otp}:ip:192.0.2.10')
    expect(memory.verification).toHaveLength(1)
    expect(sendSms).toHaveBeenCalledExactlyOnceWith(phone, expect.stringMatching(/^\d{6}$/))
  })

  it('returns a temporary error when Redis fails and does not issue a code', async () => {
    otpBudget.mockRejectedValueOnce(new Error('Redis unavailable'))
    const response = await requestCode()
    expect(response.statusCode).toBe(503)
    expect(response.json().code).toBe('OTP_UNAVAILABLE')
    expect(sendSms).not.toHaveBeenCalled()
    expect(memory.verification).toHaveLength(0)
  })

  it('returns a temporary error when Twilio fails and keeps the reservation', async () => {
    sendSms.mockRejectedValueOnce(new Error('Twilio failed'))
    const response = await requestCode()
    expect(response.statusCode).toBe(503)
    expect(response.json().code).toBe('OTP_UNAVAILABLE')
    expect(otpBudget).toHaveBeenCalledTimes(1)
  })

  it('rejects an unsupported number before consuming quota', async () => {
    const response = await requestCode('/api/auth/phone-number/send-otp', '+12025550123')
    expect(response.statusCode).toBe(400)
    expect(otpBudget).not.toHaveBeenCalled()
    expect(sendSms).not.toHaveBeenCalled()
  })

  it('uses the real OTP send path with development fixtures off', async () => {
    expect((await requestCode('/auth/otp/send', '+61412345678')).statusCode).toBe(200)
    expect(sendSms).toHaveBeenCalledTimes(1)
  })

  it('expires codes after five minutes and rejects verification after the third wrong attempt', async () => {
    expect((await requestCode()).statusCode).toBe(200)
    const actualCode = sendSms.mock.calls[0][1]
    const wrongCode = actualCode === '111111' ? '222222' : '111111'
    const verify = (otp: string) => app.inject({ method: 'POST', url: '/auth/otp/verify', payload: { phone, otp } })
    expect(new Date(memory.verification[0].expiresAt).getTime() - Date.now()).toBeGreaterThan(295_000)
    expect((await verify(wrongCode)).statusCode).toBe(401)
    expect((await verify(wrongCode)).statusCode).toBe(401)
    expect((await verify(wrongCode)).statusCode).toBeLessThan(500)
    const exhausted = await verify(actualCode)
    expect(exhausted.statusCode).toBeGreaterThanOrEqual(400)
    expect(memory.session).toHaveLength(0)

    expect((await requestCode()).statusCode).toBe(200)
    memory.verification[0].expiresAt = new Date(Date.now() - 1000)
    expect((await verify(sendSms.mock.calls[1][1])).statusCode).toBe(401)
    expect(memory.session).toHaveLength(0)
  })
})

describe('Core sessions', () => {
  it('supports credentialed web origins and keeps bearer token values out of browser responses', async () => {
    const origin = authWebOrigins[0]
    const preflight = (requestOrigin: string) => app.inject({ method: 'OPTIONS', url: '/api/auth/phone-number/verify',
      headers: { origin: requestOrigin, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' } })
    const cors = await preflight(origin)
    expect(cors.headers['access-control-allow-origin']).toBe(origin)
    expect(cors.headers['access-control-allow-credentials']).toBe('true')
    expect((await preflight('https://untrusted.example')).headers['access-control-allow-origin']).toBeUndefined()

    expect((await requestCode()).statusCode).toBe(200)
    const response = await app.inject({ method: 'POST', url: '/api/auth/phone-number/verify', headers: { origin },
      payload: { phoneNumber: phone, code: sendSms.mock.calls[0][1] } })
    expect(response.statusCode).toBe(200)
    expect(response.headers['set-auth-token']).toBeUndefined()
    expect(response.json().data.token).toBeUndefined()
    const cookies = Array.isArray(response.headers['set-cookie']) ? response.headers['set-cookie'] : [response.headers['set-cookie']]
    expect(cookies.some((cookie) => cookie?.includes('HttpOnly') && cookie.includes('SameSite=Lax'))).toBe(true)
    const cookie = cookies.filter(Boolean).map((entry) => entry!.split(';')[0]).join('; ')
    const session = await app.inject({ url: '/api/auth/get-session', headers: { origin, cookie } })
    expect(session.statusCode).toBe(200)
    expect(session.json().data.session.token).toBeUndefined()
    expect(session.headers['cache-control']).toBe('no-store')
    const sessions = await app.inject({ url: '/api/auth/list-sessions', headers: { origin, cookie } })
    expect(sessions.statusCode).toBe(200)
    expect(sessions.json().data).toHaveLength(1)
    expect(sessions.json().data[0].token).toBeUndefined()
  })

  it('forwards form-encoded Apple callbacks to Better Auth', async () => {
    const result = await app.inject({ method: 'POST', url: '/api/auth/callback/apple',
      headers: { 'content-type': 'application/x-www-form-urlencoded' }, payload: 'error=access_denied' })
    expect(result.statusCode).toBe(302)
    expect(result.headers.location).toContain('/api/auth/callback/apple?error=access_denied')
  })

  it('renews cookies, accepts bearer and cookie sessions and revokes the selected credential', async () => {
    expect((await requestCode()).statusCode).toBe(200)
    const otp = sendSms.mock.calls[0][1]
    const login = await app.inject({
      method: 'POST', url: '/api/auth/phone-number/verify', payload: { phoneNumber: phone, code: otp },
    })
    expect(login.statusCode).toBe(200)
    const cookies = (Array.isArray(login.headers['set-cookie']) ? login.headers['set-cookie'] : [login.headers['set-cookie']])
      .filter(Boolean).map((cookie) => String(cookie).split(';')[0]).join('; ')
    const authorization = `Bearer ${login.headers['set-auth-token']}`
    expect(cookies).toContain('better-auth.session_token=')
    const protectedRequest = (headers: Record<string, string>, method: 'GET' | 'POST' = 'GET') =>
      app.inject({ method, url: '/test-auth-context', headers })
    expect((await protectedRequest({ authorization })).statusCode).toBe(200)
    expect((await protectedRequest({ cookie: cookies })).statusCode).toBe(200)
    expect((await protectedRequest({ cookie: cookies, authorization: 'Bearer invalid' })).statusCode).toBe(401)
    expect((await protectedRequest({ authorization: 'Bearer mock-token-new' })).statusCode).toBe(401)
    expect((await protectedRequest({ cookie: cookies }, 'POST')).statusCode).toBe(403)
    const origin = authWebOrigins[0]
    expect((await protectedRequest({ cookie: cookies, origin }, 'POST')).statusCode).toBe(200)
    selectTradie.mockResolvedValueOnce([{ ...sampleTradie, isActive: false }])
    const inactive = await protectedRequest({ authorization })
    expect(inactive.json()).toMatchObject({ code: 'ACCOUNT_INACTIVE' })

    const session = memory.session[0]
    session.expiresAt = new Date(Date.now() + 27 * 86400_000)
    const renewed = await protectedRequest({ cookie: cookies })
    expect(renewed.headers['set-cookie']).toBeDefined()
    expect(new Date(memory.session[0].expiresAt).getTime() - Date.now()).toBeGreaterThan(29 * 86400_000)
    const logout = await app.inject({ method: 'POST', url: '/auth/logout', headers: { cookie: cookies, origin } })
    expect(logout.statusCode).toBe(200)
    expect(logout.headers['set-cookie']).toBeDefined()
    expect((await protectedRequest({ authorization })).statusCode).toBe(401)
  })

  it('returns 410 for both method mutations and keeps the legacy refresh contract', async () => {
    expect((await requestCode()).statusCode).toBe(200)
    const login = await app.inject({ method: 'POST', url: '/auth/otp/verify', payload: { phone, otp: sendSms.mock.calls[0][1] } })
    expect(login.statusCode).toBe(200)
    const payload = login.json().data
    expect(payload.refresh_token).toBe(payload.access_token)
    const refresh = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refresh_token: payload.refresh_token } })
    expect(refresh.json().data.access_token).toBe(payload.access_token)
    expect(refresh.headers.sunset).toMatch(/GMT$/)

    updateTradie.mockClear()
    const headers = { authorization: `Bearer ${payload.access_token}` }
    for (const [method, url] of [['POST', '/auth/link/email'], ['DELETE', '/auth/unlink/phone']] as const) {
      const response = await app.inject({ method, url, headers })
      expect(response.statusCode).toBe(410)
      expect(response.json().code).toBe('AUTH_METHOD_CHANGE_UNAVAILABLE')
      expect(response.headers.sunset).toMatch(/GMT$/)
    }
    expect(updateTradie).not.toHaveBeenCalled()
  })
})

describe('mobile social authentication', () => {
  it.each(['google', 'apple'] as const)('verifies %s credentials and returns one token', async (providerId) => {
    const { socialProviders } = await (auth as any).$context
    const provider = socialProviders.find((item: any) => item.id === providerId)
    const originalVerifier = provider.options.verifyIdToken
    provider.options.verifyIdToken = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    const userInfo = vi.spyOn(provider, 'getUserInfo').mockResolvedValue({
      user: { id: 'provider-user', email: 'social@example.test', emailVerified: true, name: 'Sam' },
      data: { sub: 'provider-user' },
    })
    const signIn = () => app.inject({
      method: 'POST', url: '/auth/social', payload: { provider: providerId, idToken: 'fixture-token' },
    })
    try {
      expect((await signIn()).statusCode).toBe(401)
      const result = await signIn()
      expect(result.statusCode).toBe(200)
      const session = result.json().data
      expect(session.access_token).toEqual(expect.any(String))
      expect(session).not.toHaveProperty('refresh_token')
      expect(session.expires_in).toBe(2592000)
    } finally {
      provider.options.verifyIdToken = originalVerifier
      userInfo.mockRestore()
    }
  })

  it('links by email only when both emails are verified and excludes phone placeholder addresses', async () => {
    const { socialProviders } = await (auth as any).$context
    const google = socialProviders.find((item: any) => item.id === 'google')
    const originalVerifier = google.options.verifyIdToken
    google.options.verifyIdToken = vi.fn().mockResolvedValue(true)
    const userInfo = vi.spyOn(google, 'getUserInfo')
    const register = (email: string) => app.inject({
      method: 'POST', url: '/auth/email/register',
      payload: { email, password: 'FixturePassword123!', first_name: 'Sam', last_name: 'Tester', trade_type: 'OTHER' },
    })
    const signIn = (email: string, emailVerified: boolean, id = 'google-account') => {
      userInfo.mockResolvedValueOnce({ user: { id, email, emailVerified, name: 'Sam' }, data: { sub: id } })
      return app.inject({
        method: 'POST', url: '/auth/social', payload: { provider: 'google', idToken: 'fixture-token' },
      })
    }
    try {
      const email = 'existing@example.test'
      expect((await register(email)).statusCode).toBe(201)
      expect((await signIn(email, true)).statusCode).toBe(401)
      memory.user[0].emailVerified = true
      expect((await signIn(email, false)).statusCode).toBe(401)
      expect((await signIn(email, true)).statusCode).toBe(200)
      expect((await signIn('changed@example.test', true)).statusCode).toBe(200)
      expect(memory.user).toHaveLength(1)

      expect((await signIn('61412000111@phone.tradiemate.local', true, 'different-identity')).statusCode)
        .toBeGreaterThanOrEqual(400)
      expect(memory.user).toHaveLength(1)
    } finally {
      google.options.verifyIdToken = originalVerifier
      userInfo.mockRestore()
    }
  })
})
