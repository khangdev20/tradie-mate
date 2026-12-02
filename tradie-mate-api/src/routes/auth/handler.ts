import { FastifyReply, FastifyRequest } from 'fastify'
import { and, eq } from 'drizzle-orm'
import { auth, AUTH_DEV_MOCK_USER_ID, AUTH_SESSION_SECONDS } from '../../config/auth'
import { sessionHeaders } from '../../middleware/auth.middleware'
import { betterAuthRequest, forwardAuthCookies } from '../../utils/auth-request'
import { normalizeAustralianPhone, OTP_EXPIRY_SECONDS, OTP_SEND_PATH } from '../../services/auth-otp-limiter'
import {
  checkLoginLimit,
  clearLoginFailures,
  recordLoginFailure,
  reserveForgotPassword,
} from '../../services/auth-login-limiter'
import { checkPassword, passwordRuleMessage } from '../../services/password-rules'
import { db } from '../../config/db'
import { tradies, tradieAuthMethods } from '../../db/schema/tradies'
import * as authSchema from '../../db/schema/better-auth'
import { env } from '../../config/env'

const DEV_OTP_PHONE = '+61412345678'
const DEV_OTP_CODE = '000000'
const FORGOT_PASSWORD_REPLY = { message: 'If that email exists, a reset link has been sent' }

// ─── Helpers ──────────────────────────────────────────────────────────────

async function callBetterAuth(request: FastifyRequest, path: string, body: unknown, keepSession = false) {
  const headers = sessionHeaders(request)
  if (!keepSession) {
    headers.delete('authorization')
    headers.delete('cookie')
  }
  const res = await auth.handler(betterAuthRequest(request, `/api/auth${path}`, body, headers))
  const token = res.headers.get('set-auth-token')
  const data = await res.json().catch(() => null)
  return { status: res.status, token, data, headers: res.headers }
}

function mocksEnabled() {
  return env.NODE_ENV === 'development' && env.AUTH_DEV_MOCK === '1'
}

async function tradieByAuthUserId(authUserId: string): Promise<typeof tradies.$inferSelect | undefined> {
  const [t] = await db.select().from(tradies).where(eq(tradies.authUserId, authUserId)).limit(1)
  return t
}

function sessionResponse(token: string | null, tradie: Awaited<ReturnType<typeof tradieByAuthUserId>>, isNewUser: boolean, legacy = true) {
  return {
    access_token: token,
    ...(legacy && { refresh_token: token }),
    expires_in: AUTH_SESSION_SECONDS,
    tradie_id: tradie ? tradie.id : null,
    is_new_user: isNewUser,
    first_name: tradie ? tradie.firstName : null,
    onboarding_status: tradie ? tradie.onboardingStatus : 'PHONE_VERIFIED',
  }
}

async function optionalSessionUserId(request: FastifyRequest) {
  const authorization = request.headers.authorization
  const bearer = authorization?.match(/^Bearer ([^\s,]+)$/i)?.[1]
  if (!bearer && !request.headers.cookie) return null
  if (mocksEnabled() && bearer?.startsWith('mock-token')) return AUTH_DEV_MOCK_USER_ID
  try {
    const { response } = await auth.api.getSession({
      headers: sessionHeaders(request),
      returnHeaders: true,
      query: { disableRefresh: true, disableCookieCache: true },
    })
    return response?.user?.id ?? null
  } catch {
    return null
  }
}

async function phoneTakenByOtherAccount(phone: string, exceptAuthUserId?: string | null) {
  const users = await db.select({
    id: authSchema.user.id,
    verified: authSchema.user.phoneNumberVerified,
  }).from(authSchema.user).where(eq(authSchema.user.phoneNumber, phone)).limit(2)

  if (users.some((row) => row.verified && row.id !== exceptAuthUserId)) return true

  const phoneOwners = await db.select({ authUserId: tradies.authUserId })
    .from(tradies)
    .where(eq(tradies.phone, phone))
    .limit(2)
  return phoneOwners.some((row) => row.authUserId !== exceptAuthUserId)
}

function resetPageRedirect() {
  const base = env.WEB_APP_URL ?? (env.NODE_ENV !== 'production' ? 'http://localhost:3001' : undefined)
  if (!base) throw new Error('WEB_APP_URL is required for password reset')
  return new URL('/reset-password', base).toString()
}

// ─── OTP (phone) ──────────────────────────────────────────────────────────────

export const sendOtpHandler = async (request: FastifyRequest<{ Body: { phone: string } }>, reply: FastifyReply) => {
  const phone = normalizeAustralianPhone(request.body.phone)
  if (!phone) return reply.status(400).send({ code: 'INVALID_PHONE_NUMBER', error: 'Enter a valid Australian mobile number.' })

  const sessionUserId = await optionalSessionUserId(request)
  if (sessionUserId && await phoneTakenByOtherAccount(phone, sessionUserId)) {
    return reply.status(409).send({ code: 'PHONE_EXISTS', error: 'That mobile number already has an account.' })
  }

  if (mocksEnabled() && phone === DEV_OTP_PHONE) {
    return { message: 'OTP sent (mocked)', expires_in: OTP_EXPIRY_SECONDS }
  }

  const { status, data, headers } = await callBetterAuth(request, OTP_SEND_PATH, { phoneNumber: phone }, Boolean(sessionUserId))
  if (status >= 400) {
    const retryAfter = headers.get('retry-after')
    if (retryAfter) reply.header('Retry-After', retryAfter)
    return reply.status(status).send({
      code: status === 429 ? 'RATE_LIMITED' : data?.code,
      error: data?.message ?? 'Failed to send code.',
    })
  }
  return { message: 'OTP sent', expires_in: OTP_EXPIRY_SECONDS }
}

export const verifyOtpHandler = async (request: FastifyRequest<{ Body: { phone: string; otp: string } }>, reply: FastifyReply) => {
  const { otp } = request.body
  const phone = normalizeAustralianPhone(request.body.phone)
  if (!phone) return reply.status(400).send({ code: 'INVALID_PHONE_NUMBER', error: 'Enter a valid Australian mobile number.' })

  const sessionUserId = await optionalSessionUserId(request)
  const attachMode = Boolean(sessionUserId)

  if (mocksEnabled() && phone === DEV_OTP_PHONE) {
    if (otp !== DEV_OTP_CODE) {
      return reply.status(401).send({ error: 'Invalid OTP', code: 'OTP_INVALID' })
    }
    if (attachMode) {
      await db.update(tradies).set({
        phone,
        onboardingStatus: 'PHONE_VERIFIED',
      }).where(eq(tradies.authUserId, sessionUserId!))
      const tradie = await tradieByAuthUserId(sessionUserId!)
      const token = request.headers.authorization?.match(/^Bearer ([^\s,]+)$/i)?.[1] ?? 'mock-token-new'
      return sessionResponse(token, tradie, false)
    }
    const tradie = await tradieByAuthUserId(AUTH_DEV_MOCK_USER_ID)
    return sessionResponse('mock-token-new', tradie, !tradie)
  }

  if (attachMode && await phoneTakenByOtherAccount(phone, sessionUserId)) {
    return reply.status(409).send({ code: 'PHONE_EXISTS', error: 'That mobile number already has an account.' })
  }

  const { status, token, data } = await callBetterAuth(
    request,
    '/phone-number/verify',
    {
      phoneNumber: phone,
      code: otp,
      ...(attachMode ? { updatePhoneNumber: true } : {}),
    },
    attachMode,
  )

  if (status >= 500) {
    return reply.status(503).send({ error: 'Could not verify the code. Try again.', code: 'OTP_UNAVAILABLE' })
  }
  if (status === 400 && String(data?.message ?? data?.code ?? '').toLowerCase().includes('exist')) {
    return reply.status(409).send({ code: 'PHONE_EXISTS', error: 'That mobile number already has an account.' })
  }
  if (status >= 400 || !data?.user || !token) {
    return reply.status(status === 403 || status === 429 ? 429 : 401).send({ error: data?.message || 'Invalid OTP', code: 'OTP_INVALID' })
  }

  if (attachMode) {
    await db.update(tradies).set({ phone }).where(eq(tradies.authUserId, data.user.id))
    await db.update(tradies).set({ onboardingStatus: 'PHONE_VERIFIED' })
      .where(and(eq(tradies.authUserId, data.user.id), eq(tradies.onboardingStatus, 'PHONE_PENDING')))
  }

  const tradie = await tradieByAuthUserId(data.user.id)
  if (tradie) {
    await db.update(tradieAuthMethods)
      .set({ lastUsedAt: new Date(), phone })
      .where(and(eq(tradieAuthMethods.tradieId, tradie.id), eq(tradieAuthMethods.provider, attachMode ? 'email' : 'phone')))
  }

  return sessionResponse(token, tradie, !tradie || ['PHONE_PENDING', 'PHONE_VERIFIED'].includes(tradie.onboardingStatus))
}

// ─── Email + password ─────────────────────────────────────────────────────

export const emailRegisterHandler = async (request: FastifyRequest<any>, reply: FastifyReply) => {
  const body = request.body as {
    email: string
    password: string
    name?: string
    first_name?: string
    last_name?: string
    phone?: string
    trade_type?: string
  }
  const email = body.email.trim().toLowerCase()
  const password = body.password
  const phone = body.phone ? normalizeAustralianPhone(body.phone) : null
  if (body.phone && !phone) {
    return reply.status(400).send({ code: 'INVALID_PHONE_NUMBER', error: 'Enter a valid Australian mobile number.' })
  }

  const failedRules = checkPassword(password, email)
  if (failedRules.length > 0) {
    return reply.status(422).send({
      code: 'WEAK_PASSWORD',
      error: passwordRuleMessage(failedRules),
      rules: failedRules,
    })
  }

  if (phone && await phoneTakenByOtherAccount(phone)) {
    return reply.status(409).send({ code: 'PHONE_EXISTS', error: 'That mobile number already has an account.' })
  }

  const name = (body.name?.trim()
    || `${body.first_name ?? ''} ${body.last_name ?? ''}`.trim()
    || email)

  const { status, token, data } = await callBetterAuth(request, '/sign-up/email', {
    email,
    password,
    name,
  })

  if (status >= 400 || !data?.user || !token) {
    if (data?.message?.toLowerCase().includes('exist')) {
      return reply.status(409).send({ error: 'Email already in use', code: 'EMAIL_EXISTS' })
    }
    return reply.status(status || 400).send({ error: data?.message || 'Registration failed' })
  }

  // Phone is verified later via OTP attach. Keep onboarding at PHONE_PENDING.
  const updates: Partial<typeof tradies.$inferInsert> = {
    onboardingStatus: 'PHONE_PENDING',
  }
  if (body.trade_type) updates.tradeType = body.trade_type as never
  const parts = name.includes('@') ? [] : name.split(/\s+/).filter(Boolean)
  if (parts[0]) updates.firstName = parts[0]
  if (parts.length > 1) updates.lastName = parts.slice(1).join(' ')
  if (body.first_name) updates.firstName = body.first_name
  if (body.last_name) updates.lastName = body.last_name

  await db.update(tradies).set(updates).where(eq(tradies.authUserId, data.user.id))

  const tradie = await tradieByAuthUserId(data.user.id)
  return reply.status(201).send(sessionResponse(token, tradie, true))
}

export const emailLoginHandler = async (request: FastifyRequest<any>, reply: FastifyReply) => {
  const email = String((request.body as any).email ?? '').trim().toLowerCase()
  const password = String((request.body as any).password ?? '')

  let retryAfter: number
  try {
    retryAfter = await checkLoginLimit(email, request.ip)
  } catch {
    return reply.status(503).send({ code: 'AUTH_UNAVAILABLE', error: 'Sign-in is temporarily unavailable. Try again shortly.' })
  }
  if (retryAfter > 0) {
    reply.header('Retry-After', String(retryAfter))
    return reply.status(429).send({ code: 'RATE_LIMITED', error: 'Too many tries. Wait a few minutes and try again.' })
  }

  if (mocksEnabled() && email === 'test@tradiemate.com' && password === 'Password123!') {
    try { await clearLoginFailures(email) } catch { /* ignore mock cleanup */ }
    const tradie = await tradieByAuthUserId(AUTH_DEV_MOCK_USER_ID)
    return sessionResponse('mock-token-dave', tradie, false)
  }

  const { status, token, data } = await callBetterAuth(request, '/sign-in/email', { email, password })

  if (status >= 400 || !data?.user || !token) {
    let wait = 0
    try {
      wait = await recordLoginFailure(email, request.ip)
    } catch {
      return reply.status(503).send({ code: 'AUTH_UNAVAILABLE', error: 'Sign-in is temporarily unavailable. Try again shortly.' })
    }
    if (wait > 0) {
      reply.header('Retry-After', String(wait))
      return reply.status(429).send({ code: 'RATE_LIMITED', error: 'Too many tries. Wait a few minutes and try again.' })
    }
    return reply.status(401).send({ error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' })
  }

  try {
    await clearLoginFailures(email)
  } catch {
    return reply.status(503).send({ code: 'AUTH_UNAVAILABLE', error: 'Sign-in is temporarily unavailable. Try again shortly.' })
  }

  const tradie = await tradieByAuthUserId(data.user.id)
  if (!tradie) {
    return sessionResponse(token, undefined, true)
  }

  await db.update(tradieAuthMethods)
    .set({ lastUsedAt: new Date() })
    .where(and(eq(tradieAuthMethods.tradieId, tradie.id), eq(tradieAuthMethods.provider, 'email')))

  return sessionResponse(token, tradie, false)
}

export const forgotPasswordHandler = async (request: FastifyRequest<any>, reply: FastifyReply) => {
  const email = String((request.body as any).email ?? '').trim().toLowerCase()

  let retryAfter: number
  try {
    retryAfter = await reserveForgotPassword(email, request.ip)
  } catch {
    return reply.status(503).send({ code: 'AUTH_UNAVAILABLE', error: 'Password reset is temporarily unavailable. Try again shortly.' })
  }
  if (retryAfter > 0) {
    reply.header('Retry-After', String(retryAfter))
    return reply.status(429).send({ code: 'RATE_LIMITED', error: 'Too many reset requests. Try again later.' })
  }

  try {
    await callBetterAuth(request, '/request-password-reset', {
      email,
      redirectTo: resetPageRedirect(),
    })
  } catch {
    // Keep the reply constant even when the mailer fails after Better Auth accepts the request.
  }
  return FORGOT_PASSWORD_REPLY
}

export const resetPasswordHandler = async (request: FastifyRequest<{ Body: { token: string; password: string } }>, reply: FastifyReply) => {
  const { token, password } = request.body

  // Email is unknown until Better Auth accepts the token; still enforce shape rules.
  const failedRules = checkPassword(password)
  if (failedRules.length > 0) {
    return reply.status(422).send({
      code: 'WEAK_PASSWORD',
      error: passwordRuleMessage(failedRules),
      rules: failedRules,
    })
  }

  const { status, data } = await callBetterAuth(request, '/reset-password', {
    token,
    newPassword: password,
  })

  if (status >= 400 || data?.status !== true) {
    if (status === 429) {
      const retryAfter = 60
      reply.header('Retry-After', String(retryAfter))
      return reply.status(429).send({ code: 'RATE_LIMITED', error: 'Too many reset attempts. Try again later.' })
    }
    return reply.status(400).send({ code: 'RESET_TOKEN_INVALID', error: 'This link has run out. Send a new one.' })
  }

  return { message: 'Password updated. Sign in with your new password.' }
}

// ─── Google / Apple ─────────────────────────────────────────────────────────

async function mobileSocialSignIn(
  request: FastifyRequest,
  reply: FastifyReply,
  provider: 'google' | 'apple',
  idToken: string,
  format: 'canonical' | 'callback' | 'sso',
) {
  const { status, token, data } = await callBetterAuth(request, '/sign-in/social', {
    provider,
    idToken: { token: idToken },
  })

  if (status >= 400 || !data?.user || !token) {
    const error = data?.message === 'account not linked'
      ? 'Use your existing sign-in method for this account.'
      : data?.message ?? 'Social sign-in failed.'
    if (format === 'sso') {
      return reply.status(401).send({ success: false, error: { message: error } })
    }
    return reply.status(status >= 400 ? status : 401).send({ error, code: data?.code })
  }

  const tradie = await tradieByAuthUserId(data.user.id)
  if (format === 'sso') {
    return {
      success: true,
      data: {
        accessToken: token,
        refreshToken: token,
        user: {
          id: tradie?.id ?? data.user.id,
          email: tradie?.email ?? data.user.email ?? null,
          fullName: tradie ? `${tradie.firstName} ${tradie.lastName}`.trim() : (data.user.name ?? ''),
          phone: tradie?.phone ?? null,
          isOnboarded: tradie?.isOnboarded ?? false,
        },
      },
    }
  }

  if (tradie) {
    await db.update(tradieAuthMethods)
      .set({ lastUsedAt: new Date() })
      .where(and(eq(tradieAuthMethods.tradieId, tradie.id), eq(tradieAuthMethods.provider, provider)))
    const profile = provider === 'google' ? { googleId: data.user.id } : { appleId: data.user.id }
    await db.update(tradies).set(profile).where(eq(tradies.id, tradie.id))
  }

  return sessionResponse(token, tradie, !tradie || tradie.onboardingStatus === 'PHONE_PENDING', format !== 'canonical')
}

export function socialHandler(request: FastifyRequest<{ Body: { provider: 'google' | 'apple'; idToken: string } }>, reply: FastifyReply) {
  const { provider, idToken } = request.body
  return mobileSocialSignIn(request, reply, provider, idToken, 'canonical')
}

export function oauthCallbackHandler(request: FastifyRequest<{ Body: { provider: 'google' | 'apple'; id_token: string } }>, reply: FastifyReply) {
  const { provider, id_token } = request.body
  return mobileSocialSignIn(request, reply, provider, id_token, 'callback')
}

export function ssoHandler(request: FastifyRequest<{ Body: { provider?: string; idToken?: string } | undefined }>, reply: FastifyReply) {
  const { provider, idToken } = request.body ?? {}
  if ((provider !== 'GOOGLE' && provider !== 'APPLE') || typeof idToken !== 'string' || !idToken) {
    return reply.status(400).send({ success: false, error: { message: 'A supported provider and idToken are required.' } })
  }
  return mobileSocialSignIn(request, reply, provider === 'GOOGLE' ? 'google' : 'apple', idToken, 'sso')
}

export function authMethodUnavailable(_request: FastifyRequest, reply: FastifyReply) {
  return reply.status(410).send({
    error: 'Sign-in methods cannot be changed here. You can still use your existing sign-in methods.',
    code: 'AUTH_METHOD_CHANGE_UNAVAILABLE',
  })
}

export const getAuthMethodsHandler = async (request: FastifyRequest, reply: FastifyReply) => {
  const tradie = request.tradie!
  const methods = await db.select().from(tradieAuthMethods).where(eq(tradieAuthMethods.tradieId, tradie.id))
  return methods
}

// ─── Session ─────────────────────────────────────────────────────────────────

export const refreshHandler = async (request: FastifyRequest<{ Body: { refresh_token: string } }>, reply: FastifyReply) => {
  const token = request.body.refresh_token
  if (mocksEnabled() && token.startsWith('mock-token')) {
    return { access_token: token, expires_in: AUTH_SESSION_SECONDS }
  }
  const headers = sessionHeaders(request)
  headers.delete('cookie')
  headers.set('authorization', `Bearer ${token}`)
  const { response } = await auth.api.getSession({ headers, returnHeaders: true })
  if (!response?.session) {
    return reply.status(401).send({ error: 'Invalid or expired token', code: 'UNAUTHORIZED' })
  }
  return {
    access_token: token,
    expires_in: Math.max(0, Math.floor((new Date(response.session.expiresAt).getTime() - Date.now()) / 1000)),
  }
}

export const logoutHandler = async (request: FastifyRequest, reply: FastifyReply) => {
  if (request.authSessionToken) {
    const res = await auth.handler(betterAuthRequest(request, '/api/auth/revoke-session', {
      token: request.authSessionToken,
    }, sessionHeaders(request)))
    const data = await res.json().catch(() => null)
    if (!res.ok || data?.status !== true) {
      return reply.status(503).send({ error: 'Could not sign out. Try again.', code: 'SIGN_OUT_UNAVAILABLE' })
    }
    if (!request.headers.authorization) forwardAuthCookies(reply, res.headers)
  }
  return { message: 'Logged out successfully' }
}
