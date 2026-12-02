import { beforeEach, describe, expect, it, vi } from 'vitest'

describe('P0 onboarding high-priority regressions', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
  })

  it('returns ONBOARDING_INCOMPLETE when tradie is not onboarded', async () => {
    const { requireOnboarded } = await import('../../src/middleware/auth.middleware')

    const send = vi.fn()
    const reply = {
      status: vi.fn().mockReturnValue({ send }),
    } as any

    await requireOnboarded(
      {
        tradie: { isOnboarded: false },
      } as any,
      reply,
    )

    expect(reply.status).toHaveBeenCalledWith(403)
    expect(send).toHaveBeenCalledWith({
      error: 'Onboarding incomplete',
      code: 'ONBOARDING_INCOMPLETE',
    })
  })

  it('accepts 000000 only for the test phone with development mocks enabled', async () => {
    const authEnv = { NODE_ENV: 'development', AUTH_DEV_MOCK: '1' }
    vi.doMock('../../src/config/env', () => ({
      env: authEnv,
    }))

    vi.doMock('../../src/utils/redis', () => ({
      redis: {
        get: vi.fn().mockResolvedValue(null),
        set: vi.fn().mockResolvedValue(undefined),
        incr: vi.fn().mockResolvedValue(undefined),
      },
    }))

    vi.doMock('../../src/config/db', () => ({
      db: {
        select: vi.fn(() => ({
          from: vi.fn(() => ({
            where: vi.fn(() => ({
              limit: vi.fn().mockResolvedValue([]),
            })),
          })),
        })),
      },
    }))

    vi.doMock('../../src/config/auth', () => ({
      AUTH_DEV_MOCK_USER_ID: '00000000-0000-0000-0000-000000000000',
      AUTH_SESSION_SECONDS: 2592000,
      auth: {
        // Real number path: Better Auth verify fails (invalid OTP) => 401.
        handler: vi.fn().mockResolvedValue(
          new Response(JSON.stringify({ message: 'bad otp' }), {
            status: 401,
            headers: { 'content-type': 'application/json' },
          }),
        ),
        api: { getSession: vi.fn().mockResolvedValue(null) },
      },
    }))

    const { verifyOtpHandler } = await import('../../src/routes/auth/handler')

    const makeReply = () => {
      const send = vi.fn()
      return {
        status: vi.fn().mockReturnValue({ send }),
        send,
      }
    }

    const okReply = makeReply()
    const ok = await verifyOtpHandler(
      { body: { phone: '+61412345678', otp: '000000' }, headers: {}, method: 'POST' } as any,
      okReply as any,
    )
    expect(ok).toMatchObject({
      access_token: 'mock-token-new',
      onboarding_status: 'PHONE_VERIFIED',
      is_new_user: true,
    })

    const requestContext = { method: 'POST', headers: {}, host: 'localhost', protocol: 'http', ip: '127.0.0.1' }
    async function expectRejected(phone: string, otp: string) {
      const reply = makeReply()
      await verifyOtpHandler({ ...requestContext, body: { phone, otp } } as any, reply as any)
      expect(reply.status).toHaveBeenCalledWith(401)
      expect(reply.send).toHaveBeenCalledWith(expect.objectContaining({ code: 'OTP_INVALID' }))
    }

    await expectRejected('+61412345678', '123456')
    await expectRejected('+61499999999', '000000')
    authEnv.AUTH_DEV_MOCK = '0'
    await expectRejected('+61412345678', '000000')
  })

  it('checks existing documents by tradie + doc_type key', async () => {
    const andMock = vi.fn(() => ({ op: 'and' }))
    const eqMock = vi.fn(() => ({ op: 'eq' }))

    vi.doMock('drizzle-orm', async (importOriginal) => {
      const actual = await importOriginal<typeof import('drizzle-orm')>()
      return {
        ...actual,
        and: andMock,
        eq: eqMock,
      }
    })

    vi.doMock('../../src/config/env', () => ({
      env: {
        AWS_REGION: 'ap-southeast-2',
      },
    }))

    // R2 is not configured in tests => handler skips upload (no real storage call).
    vi.doMock('../../src/config/r2', () => ({
      getR2Client: () => null,
      R2_BUCKET: 'tradiemate-docs',
      r2PublicUrl: (key: string) => `https://r2.local/${key}`,
      r2KeyFromUrl: (url: string) => url,
    }))

    vi.doMock('../../src/services/s3.service', () => ({
      uploadToS3: vi.fn().mockResolvedValue('https://r2.local/doc'),
    }))

    vi.doMock('../../src/services/onboarding.service', () => ({
      OnboardingService: {
        refreshDocumentStatus: vi.fn().mockResolvedValue(undefined),
      },
    }))

    const dbMock = {
      select: vi.fn(() => ({
        from: vi.fn(() => ({
          where: vi.fn().mockResolvedValue([]),
        })),
      })),
      insert: vi.fn(() => ({
        values: vi.fn(() => ({
          returning: vi.fn().mockResolvedValue([{ id: 'doc-1' }]),
        })),
      })),
      update: vi.fn(() => ({
        set: vi.fn(() => ({
          where: vi.fn().mockResolvedValue([]),
        })),
      })),
    }

    vi.doMock('../../src/config/db', () => ({
      db: dbMock,
    }))

    const { uploadDocumentHandler } = await import('../../src/routes/onboarding/handler')

    const reply = {
      status: vi.fn().mockReturnThis(),
      send: vi.fn().mockReturnThis(),
    } as any

    const request = {
      tradie: { id: 'tradie-1' },
      file: vi.fn().mockResolvedValue({
        fields: {
          doc_type: { value: 'TRADE_LICENCE' },
        },
        mimetype: 'application/pdf',
        file: (async function* () {
          yield Buffer.from('pdf-data')
        })(),
      }),
    } as any

    await uploadDocumentHandler(request, reply)

    expect(andMock).toHaveBeenCalledTimes(1)
    expect(andMock.mock.calls[0]).toHaveLength(2)
    expect(eqMock.mock.calls.length).toBeGreaterThanOrEqual(2)
    expect(reply.status).toHaveBeenCalledWith(202)
  })
})
