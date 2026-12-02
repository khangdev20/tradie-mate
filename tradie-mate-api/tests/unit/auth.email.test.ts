import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildApp } from '../../src/app'

const {
  memory,
  loginLimit,
  recordFailure,
  clearFailures,
  forgotLimit,
  sendEmail,
  selectLimit,
  updateTradie,
} = vi.hoisted(() => ({
  memory: { user: [] as any[], account: [] as any[], verification: [] as any[], session: [] as any[] },
  loginLimit: vi.fn(),
  recordFailure: vi.fn(),
  clearFailures: vi.fn(),
  forgotLimit: vi.fn(),
  sendEmail: vi.fn(),
  selectLimit: vi.fn(),
  updateTradie: vi.fn(),
}))

vi.mock('better-auth/adapters/drizzle', async () => {
  const { memoryAdapter } = await import('better-auth/adapters/memory')
  return { drizzleAdapter: () => memoryAdapter(memory) }
})

vi.mock('../../src/config/db', () => ({
  db: {
    select: () => ({ from: () => ({ where: () => ({ limit: selectLimit }) }) }),
    update: () => ({ set: () => ({ where: updateTradie }) }),
    insert: () => ({ values: () => ({ onConflictDoNothing: () => ({ returning: async () => [] }) }) }),
  },
}))

vi.mock('../../src/services/auth-login-limiter', () => ({
  checkLoginLimit: loginLimit,
  recordLoginFailure: recordFailure,
  clearLoginFailures: clearFailures,
  reserveForgotPassword: forgotLimit,
}))

vi.mock('../../src/services/email.service', async () => {
  const actual = await vi.importActual<typeof import('../../src/services/email.service')>('../../src/services/email.service')
  return { ...actual, sendEmail }
})

const sampleTradie = {
  id: 'tradie-email',
  firstName: 'Dave',
  lastName: 'Plumber',
  onboardingStatus: 'PHONE_PENDING',
  isActive: true,
  email: 'dave@tradiemate.com',
}

let app: FastifyInstance

beforeAll(async () => {
  app = await buildApp()
})

afterAll(async () => {
  await app.close()
})

beforeEach(() => {
  vi.resetAllMocks()
  Object.values(memory).forEach((table) => table.splice(0))
  selectLimit.mockResolvedValue([sampleTradie])
  loginLimit.mockResolvedValue(0)
  recordFailure.mockResolvedValue(0)
  clearFailures.mockResolvedValue(undefined)
  forgotLimit.mockResolvedValue(0)
  sendEmail.mockResolvedValue(undefined)
  updateTradie.mockResolvedValue(undefined)
})

describe('password rules on register', () => {
  it('rejects a weak password before creating the account', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/email/register',
      payload: {
        email: 'new@tradiemate.com',
        password: 'password',
        name: 'New Tradie',
        phone: '0412 345 678',
      },
    })
    expect(response.statusCode).toBe(422)
    expect(response.json().code).toBe('WEAK_PASSWORD')
    expect(memory.user).toHaveLength(0)
  })
})

describe('email login limiter', () => {
  it('returns 429 with Retry-After when the email is locked out', async () => {
    loginLimit.mockResolvedValueOnce(840)
    const response = await app.inject({
      method: 'POST',
      url: '/auth/email/login',
      remoteAddress: '198.51.100.10',
      payload: { email: 'dave@tradiemate.com', password: 'wrong' },
    })
    expect(response.statusCode).toBe(429)
    expect(response.headers['retry-after']).toBe('840')
    expect(response.json().code).toBe('RATE_LIMITED')
  })

  it('fails closed when Redis is down', async () => {
    loginLimit.mockRejectedValueOnce(new Error('Redis unavailable'))
    const response = await app.inject({
      method: 'POST',
      url: '/auth/email/login',
      payload: { email: 'dave@tradiemate.com', password: 'Password123!' },
    })
    expect(response.statusCode).toBe(503)
    expect(response.json().code).toBe('AUTH_UNAVAILABLE')
  })
})

describe('forgot and reset password', () => {
  it('always answers 200 for forgot-password and sends through the console driver path', async () => {
    // Seed a Better Auth user so the reset email is actually generated.
    const created = await app.inject({
      method: 'POST',
      url: '/auth/email/register',
      payload: {
        email: 'resetme@tradiemate.com',
        password: 'Password123!',
        name: 'Reset Me',
      },
    })
    expect(created.statusCode).toBe(201)

    sendEmail.mockClear()
    const response = await app.inject({
      method: 'POST',
      url: '/auth/email/forgot-password',
      remoteAddress: '198.51.100.20',
      payload: { email: 'resetme@tradiemate.com' },
    })
    expect(response.statusCode).toBe(200)
    expect(JSON.stringify(response.json())).toMatch(/reset link/i)
    expect(forgotLimit).toHaveBeenCalled()
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({
      to: 'resetme@tradiemate.com',
      text: expect.stringContaining('/reset-password?token='),
    }))
  })

  it('returns the same reply for an unknown email', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/email/forgot-password',
      payload: { email: 'missing@tradiemate.com' },
    })
    expect(response.statusCode).toBe(200)
    expect(JSON.stringify(response.json())).toMatch(/reset link/i)
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('rejects an invalid reset token with one code', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/email/reset-password',
      payload: { token: 'not-a-real-token', password: 'Password123!' },
    })
    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('RESET_TOKEN_INVALID')
  })

  it('rejects a weak new password', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/email/reset-password',
      payload: { token: 'any-token', password: 'password' },
    })
    expect(response.statusCode).toBe(422)
    expect(response.json().code).toBe('WEAK_PASSWORD')
  })
})

describe('register phone pre-check', () => {
  it('returns PHONE_EXISTS when another verified account already owns the number', async () => {
    selectLimit.mockResolvedValueOnce([{ id: 'other-user', verified: true }])
    const response = await app.inject({
      method: 'POST',
      url: '/auth/email/register',
      payload: {
        email: 'fresh@tradiemate.com',
        password: 'Password123!',
        name: 'Fresh Tradie',
        phone: '0412 999 888',
      },
    })
    expect(response.statusCode).toBe(409)
    expect(response.json().code).toBe('PHONE_EXISTS')
    expect(memory.user).toHaveLength(0)
  })
})
