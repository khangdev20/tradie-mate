import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../src/utils/redis', () => {
  const store = new Map<string, string>()
  return {
    redis: {
      status: 'ready',
      get: vi.fn(async (key: string) => store.get(key) ?? null),
      set: vi.fn(async (key: string, value: string) => {
        store.set(key, value)
        return 'OK'
      }),
      eval: vi.fn(async () => 0),
      __store: store,
    },
  }
})

vi.mock('../../src/config/env', () => ({
  env: {
    NODE_ENV: 'test',
    JWT_SECRET: 'test-jwt-secret-at-least-32-characters',
  },
}))

describe('sendTransactionalSms', () => {
  beforeEach(() => {
    vi.resetModules()
    process.env.TWILIO_ACCOUNT_SID = ''
    process.env.TWILIO_AUTH_TOKEN = ''
    process.env.TWILIO_FROM_NUMBER = '+61400000000'
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('returns a test message id when Twilio is not configured in test', async () => {
    const { sendTransactionalSms } = await import('../../src/services/sms.service')
    const result = await sendTransactionalSms({
      orgId: '00000000-0000-0000-0000-0000000000aa',
      to: '+61412345678',
      body: 'Thanks for your enquiry',
      purpose: 'enquiry_reply',
      timezone: 'Australia/Brisbane',
    })
    expect(result.messageId).toMatch(/^test-/)
  })

  it('refuses opted-out recipients', async () => {
    const { redis } = await import('../../src/utils/redis')
    const { createHmac } = await import('node:crypto')
    const orgId = '00000000-0000-0000-0000-0000000000aa'
    const phone = '+61412345678'
    const hash = createHmac('sha256', 'test-jwt-secret-at-least-32-characters')
      .update(`${orgId}:${phone}`)
      .digest('hex')
    await redis.set(`sms:optout:${orgId}:${hash}`, '1')

    const { sendTransactionalSms } = await import('../../src/services/sms.service')
    await expect(
      sendTransactionalSms({
        orgId,
        to: phone,
        body: 'Nudge',
        purpose: 'quote_nudge',
        timezone: 'Australia/Brisbane',
      }),
    ).rejects.toMatchObject({ code: 'SMS_OPTED_OUT', statusCode: 409 })
  })
})
