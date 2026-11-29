import { FastifyReply, FastifyRequest } from 'fastify'
import { eq, and } from 'drizzle-orm'
import { auth } from '../../config/auth'
import { fromNodeHeaders } from 'better-auth/node'
import { db } from '../../config/db'
import { tradies, tradieAuthMethods } from '../../db/schema/tradies'
import { redis } from '../../utils/redis'
import { env } from '../../config/env'

// ─── Helpers ──────────────────────────────────────────────────────────────

// Read the token and user ID from Better Auth's response (set-auth-token header and body).
async function callBetterAuth(path: string, body: any) {
  const req = new Request(`http://local${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const res = await auth.handler(req)
  const token = res.headers.get('set-auth-token') // the bearer plugin issues the token in this header
  let data: any = null
  try {
    data = await res.clone().json()
  } catch {
    data = null
  }
  return { status: res.status, token, data }
}

async function tradieByAuthUserId(authUserId: string) {
  const [t] = await db.select().from(tradies).where(eq(tradies.authUserId, authUserId)).limit(1)
  return t
}

function sessionResponse(token: string | null, user: any, tradie: any, isNewUser: boolean) {
  return {
    access_token: token,
    refresh_token: token, // Better Auth uses a single bearer token. The app stores that same value.
    expires_in: 60 * 60 * 24 * 7,
    tradie_id: tradie ? tradie.id : null,
    is_new_user: isNewUser,
    first_name: tradie ? tradie.firstName : null,
    onboarding_status: tradie ? tradie.onboardingStatus : 'PHONE_VERIFIED',
  }
}

// ─── OTP (phone) ──────────────────────────────────────────────────────────────

export const sendOtpHandler = async (request: FastifyRequest<any>, reply: FastifyReply) => {
  const { phone } = request.body as any

  const rateLimitKey = `otp_rate:${phone}`
  const count = await redis.get(rateLimitKey)
  if (count && parseInt(count) >= 3) {
    return reply.status(429).send({
      success: false,
      error: { statusCode: 429, code: 'OTP_RATE_LIMIT', message: 'Too many OTP requests. Please try again in 10 minutes.' },
    })
  }

  if (env.NODE_ENV === 'development' && phone === '+61412345678') {
    return { message: 'OTP sent (mocked)', expires_in: 60 }
  }

  const { status, data } = await callBetterAuth('/api/auth/phone-number/send-otp', { phoneNumber: phone })
  if (status >= 400) {
    return reply.status(status).send({ error: data?.message || 'Failed to send OTP' })
  }

  if (!count) await redis.set(rateLimitKey, '1', 'EX', 600)
  else await redis.incr(rateLimitKey)

  return { message: 'OTP sent', expires_in: 60 }
}

export const verifyOtpHandler = async (request: FastifyRequest<any>, reply: FastifyReply) => {
  const { phone, otp } = request.body as any

  // Dev mock
  if (env.NODE_ENV === 'development' && phone === '+61412345678' && otp === '123456') {
    const tradie = await tradieByAuthUserId('00000000-0000-0000-0000-000000000000')
    return {
      access_token: 'mock-token-new',
      refresh_token: 'mock-refresh-new',
      expires_in: 3600 * 24 * 365,
      tradie_id: tradie ? tradie.id : null,
      is_new_user: !tradie,
      first_name: tradie ? tradie.firstName : null,
      onboarding_status: tradie ? tradie.onboardingStatus : 'PHONE_VERIFIED',
    }
  }

  const { status, token, data } = await callBetterAuth('/api/auth/phone-number/verify', {
    phoneNumber: phone,
    code: otp,
  })

  if (status >= 400 || !data?.user) {
    return reply.status(status === 403 ? 429 : 401).send({ error: data?.message || 'Invalid OTP', code: 'OTP_INVALID' })
  }

  const tradie = await tradieByAuthUserId(data.user.id)
  if (tradie) {
    await db.update(tradieAuthMethods)
      .set({ lastUsedAt: new Date() })
      .where(and(eq(tradieAuthMethods.tradieId, tradie.id), eq(tradieAuthMethods.provider, 'phone')))
  }

  return sessionResponse(token, data.user, tradie, !tradie)
}

// ─── Email + password ─────────────────────────────────────────────────────

export const emailRegisterHandler = async (request: FastifyRequest<any>, reply: FastifyReply) => {
  const { email, password, first_name, last_name } = request.body as any

  const { status, token, data } = await callBetterAuth('/api/auth/sign-up/email', {
    email,
    password,
    name: `${first_name ?? ''} ${last_name ?? ''}`.trim() || email,
  })

  if (status >= 400 || !data?.user) {
    if (data?.message?.toLowerCase().includes('exist')) {
      return reply.status(409).send({ error: 'Email already in use', code: 'EMAIL_EXISTS' })
    }
    return reply.status(status || 400).send({ error: data?.message || 'Registration failed' })
  }

  // databaseHooks.user.create.after already created the tradie. Update the trade type.
  const { trade_type } = request.body as any
  if (trade_type) {
    await db.update(tradies).set({ tradeType: trade_type }).where(eq(tradies.authUserId, data.user.id))
  }

  const tradie = await tradieByAuthUserId(data.user.id)
  return reply.status(201).send(sessionResponse(token, data.user, tradie, true))
}

export const emailLoginHandler = async (request: FastifyRequest<any>, reply: FastifyReply) => {
  const { email, password } = request.body as any

  if (env.NODE_ENV === 'development' && email === 'test@tradiemate.com' && password === 'Password123!') {
    const tradie = await tradieByAuthUserId('00000000-0000-0000-0000-000000000000')
    return {
      access_token: 'mock-token-dave',
      refresh_token: 'mock-refresh-token-dave',
      expires_in: 3600 * 24 * 365,
      tradie_id: tradie ? tradie.id : null,
      is_new_user: false,
    }
  }

  const { status, token, data } = await callBetterAuth('/api/auth/sign-in/email', { email, password })

  if (status >= 400 || !data?.user) {
    return reply.status(401).send({ error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' })
  }

  const tradie = await tradieByAuthUserId(data.user.id)
  if (!tradie) {
    return reply.status(404).send({ error: 'Account not found', code: 'TRADIE_NOT_FOUND' })
  }

  await db.update(tradieAuthMethods)
    .set({ lastUsedAt: new Date() })
    .where(and(eq(tradieAuthMethods.tradieId, tradie.id), eq(tradieAuthMethods.provider, 'email')))

  return sessionResponse(token, data.user, tradie, false)
}

export const forgotPasswordHandler = async (request: FastifyRequest<any>, reply: FastifyReply) => {
  const { email } = request.body as any
  // Always return 200 to avoid revealing whether the email exists.
  await callBetterAuth('/api/auth/request-password-reset', {
    email,
    redirectTo: 'tradiemate://auth/reset-password',
  })
  return { message: 'If that email exists, a reset link has been sent' }
}

// ─── Google / Apple ─────────────────────────────────────────────────────────

async function socialIdTokenSignIn(provider: 'google' | 'apple', idToken: string) {
  // Better Auth verifies the native id_token from the Google or Apple mobile SDK.
  return callBetterAuth('/api/auth/sign-in/social', {
    provider,
    idToken: { token: idToken },
  })
}

export const oauthCallbackHandler = async (request: FastifyRequest<any>, reply: FastifyReply) => {
  const { provider, id_token } = request.body as any
  const { status, token, data } = await socialIdTokenSignIn(provider, id_token)

  if (status >= 400 || !data?.user) {
    return reply.status(status || 400).send({ error: data?.message || 'OAuth failed' })
  }

  const tradie = await tradieByAuthUserId(data.user.id)
  const isNewUser = !tradie
  if (tradie) {
    await db.update(tradieAuthMethods)
      .set({ lastUsedAt: new Date() })
      .where(and(eq(tradieAuthMethods.tradieId, tradie.id), eq(tradieAuthMethods.provider, provider)))
    if (provider === 'google') await db.update(tradies).set({ googleId: data.user.id }).where(eq(tradies.id, tradie.id))
    if (provider === 'apple') await db.update(tradies).set({ appleId: data.user.id }).where(eq(tradies.id, tradie.id))
  }

  return sessionResponse(token, data.user, tradie, isNewUser)
}

/**
 * POST /auth/sso — Google & Apple SSO (different payload shape: uppercase provider, camelCase idToken)
 */
export const ssoHandler = async (request: FastifyRequest<any>, reply: FastifyReply) => {
  const { provider, idToken } = request.body as { provider: 'GOOGLE' | 'APPLE'; idToken: string }
  if (!provider || !idToken) {
    return reply.status(400).send({ success: false, error: { message: 'provider and idToken are required.' } })
  }

  const p = provider === 'GOOGLE' ? 'google' : 'apple'
  const { status, token, data } = await socialIdTokenSignIn(p, idToken)

  if (status >= 400 || !data?.user) {
    return reply.status(401).send({ success: false, error: { message: data?.message || 'SSO validation failed.' } })
  }

  const tradie = await tradieByAuthUserId(data.user.id)

  return reply.status(200).send({
    success: true,
    data: {
      accessToken: token,
      refreshToken: token,
      user: {
        id: tradie?.id ?? data.user.id,
        fullName: tradie ? `${tradie.firstName} ${tradie.lastName}`.trim() : (data.user.name ?? ''),
        phone: tradie?.phone ?? null,
        email: tradie?.email ?? data.user.email ?? null,
        isOnboarded: tradie?.isOnboarded ?? false,
      },
    },
  })
}

// ─── Link / Unlink / Methods ────────────────────────────────────────────────

export const linkProviderHandler = async (request: FastifyRequest<any>, reply: FastifyReply) => {
  const { provider } = request.params as any
  const { email, phone } = request.body as any
  const tradie = request.tradie!
  const user = request.user as any

  const [existing] = await db
    .select()
    .from(tradieAuthMethods)
    .where(and(eq(tradieAuthMethods.tradieId, tradie.id), eq(tradieAuthMethods.provider, provider)))
    .limit(1)

  if (existing) {
    return reply.status(409).send({ error: `${provider} already linked`, code: 'PROVIDER_ALREADY_LINKED' })
  }

  await db.insert(tradieAuthMethods).values({
    tradieId: tradie.id,
    provider,
    providerId: user.id,
    email: email || null,
    phone: phone || null,
    isPrimary: false,
  })

  if (provider === 'email') await db.update(tradies).set({ email, hasPassword: true }).where(eq(tradies.id, tradie.id))
  if (provider === 'google') await db.update(tradies).set({ googleId: user.id }).where(eq(tradies.id, tradie.id))
  if (provider === 'apple') await db.update(tradies).set({ appleId: user.id }).where(eq(tradies.id, tradie.id))
  if (provider === 'phone') await db.update(tradies).set({ phone }).where(eq(tradies.id, tradie.id))

  return { message: `${provider} linked successfully` }
}

export const unlinkProviderHandler = async (request: FastifyRequest<any>, reply: FastifyReply) => {
  const { provider } = request.params as any
  const tradie = request.tradie!

  const methods = await db.select().from(tradieAuthMethods).where(eq(tradieAuthMethods.tradieId, tradie.id))
  if (methods.length <= 1) {
    return reply.status(400).send({ error: 'Cannot remove your only login method', code: 'LAST_AUTH_METHOD' })
  }

  await db.delete(tradieAuthMethods)
    .where(and(eq(tradieAuthMethods.tradieId, tradie.id), eq(tradieAuthMethods.provider, provider)))

  return { message: `${provider} unlinked` }
}

export const getAuthMethodsHandler = async (request: FastifyRequest, reply: FastifyReply) => {
  const tradie = request.tradie!
  const methods = await db.select().from(tradieAuthMethods).where(eq(tradieAuthMethods.tradieId, tradie.id))
  return methods
}

// ─── Session ─────────────────────────────────────────────────────────────────

export const refreshHandler = async (request: FastifyRequest<any>, reply: FastifyReply) => {
  // Better Auth renews bearer tokens automatically on getSession. Here, verify
  // the token is still valid and return the same token.
  const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) })
  if (!session?.session) {
    return reply.status(401).send({ error: 'Invalid refresh token' })
  }
  return {
    access_token: (session.session as any).token,
    expires_in: 60 * 60 * 24 * 7,
  }
}

export const logoutHandler = async (request: FastifyRequest, reply: FastifyReply) => {
  const req = new Request('http://local/api/auth/sign-out', {
    method: 'POST',
    headers: fromNodeHeaders(request.headers),
  })
  await auth.handler(req)
  return { message: 'Logged out successfully' }
}
