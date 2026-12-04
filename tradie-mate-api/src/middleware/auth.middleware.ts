import { bindTenant } from '@tradiemate/contracts/tenant-db'
import { db } from '../config/db'
import { env } from '../config/env'
import { tradies } from '../db/schema'
import { eq } from 'drizzle-orm'
import { auth, authWebOrigins, AUTH_DEV_MOCK_USER_ID } from '../config/auth'
import { fromNodeHeaders } from 'better-auth/node'
import type { FastifyRequest, FastifyReply } from 'fastify'
import { AUTH_CLIENT_IP_HEADER, forwardAuthCookies } from '../utils/auth-request'
import { resolveSessionProfile, SessionProfileError } from '../services/session-profile.service'

const safeMethods = ['GET', 'HEAD', 'OPTIONS']

export async function findAuthAccount(userId: string) {
  // Some imported Better Auth identities predate the UUID-backed Core account.
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(userId)) return undefined
  const [account] = await db.select().from(tradies).where(eq(tradies.authUserId, userId)).limit(1)
  return account
}

export function sendProfileError(req: FastifyRequest, reply: FastifyReply, error: unknown, internal = false) {
  const failure = error instanceof SessionProfileError ? error
    : new SessionProfileError(503, 'AUTH_UNAVAILABLE', 'Authentication is temporarily unavailable')
  const report = { requestId: req.id, reason: failure.reason, ...failure.context }
  if (failure.status >= 500) req.log.error(report, 'Session profile resolution failed')
  else if (internal || failure.code === 'PROFILE_ENDED') req.log.warn(report, 'Session profile resolution refused')
  return reply.status(failure.status).send(internal
    ? { success: false, error: { code: failure.code, message: failure.message } }
    : { error: failure.message, code: failure.code })
}

export function sessionHeaders(req: FastifyRequest) {
  const headers = fromNodeHeaders(req.headers)
  headers.set(AUTH_CLIENT_IP_HEADER, req.ip)
  if (headers.has('authorization')) headers.delete('cookie')
  return headers
}

async function authenticate(req: FastifyRequest, reply: FastifyReply, tradieRequired: boolean, resolveProfile: boolean) {
  const authorization = req.headers.authorization
  const bearer = authorization?.match(/^Bearer ([^\s,]+)$/i)?.[1]
  if ((authorization !== undefined && !bearer) || (!bearer && !req.headers.cookie)) {
    return reply.status(401).send({ error: 'Authentication required', code: 'UNAUTHORIZED' })
  }

  let user: FastifyRequest['user'] | undefined
  let renewalHeaders: Headers | undefined
  const blockedOrigin = !bearer && !safeMethods.includes(req.method) &&
    !authWebOrigins.includes(req.headers.origin ?? '')
  const mock = env.NODE_ENV === 'development' && env.AUTH_DEV_MOCK === '1' && bearer?.startsWith('mock-token')
  if (mock) {
    user = { id: AUTH_DEV_MOCK_USER_ID, email: 'test@tradiemate.com' }
  } else {
    try {
      const { response, headers } = await auth.api.getSession({
        headers: sessionHeaders(req),
        returnHeaders: true,
        query: { disableRefresh: req.routeOptions.config.skipAuthRenewal || blockedOrigin, disableCookieCache: true },
      })
      if (response?.user) user = { id: response.user.id, email: response.user.email ?? null }
      req.authSessionToken = response?.session.token
      if (response?.session) req.authSession = { id: response.session.id, userId: response.session.userId }
      renewalHeaders = headers
    } catch {
      req.log.error('Better Auth could not validate a session')
      return reply.status(503).send({ error: 'Authentication is temporarily unavailable', code: 'AUTH_UNAVAILABLE' })
    }
  }
  if (!user) {
    return reply.status(401).send({ error: 'Invalid or expired token', code: 'UNAUTHORIZED' })
  }
  if (blockedOrigin) {
    return reply.status(403).send({ error: 'Origin not allowed', code: 'FORBIDDEN_ORIGIN' })
  }

  let tradie
  try {
    tradie = await findAuthAccount(user.id)
  } catch (error) {
    return sendProfileError(req, reply, error)
  }

  if (!tradie && tradieRequired) {
    return reply.status(403).send({ error: 'Tradie profile not found', code: 'FORBIDDEN' })
  }

  if (tradie && !tradie.isActive) {
    return reply.status(403).send({ error: 'Account inactive', code: 'ACCOUNT_INACTIVE' })
  }

  req.user = user
  if (tradie) req.tradie = tradie
  if (!bearer && renewalHeaders) forwardAuthCookies(reply, renewalHeaders)
  if (resolveProfile && tradie) {
    try {
      if (!req.authSession) throw new SessionProfileError(401, 'UNAUTHORIZED', 'A stored session is required')
      const context = await resolveSessionProfile(req.authSession, tradie.id)
      const { id, orgId, role } = context.activeProfile
      bindTenant(orgId)
      req.authProfileContext = { accountId: tradie.id, profileId: id, orgId, role }
      const expected = req.headers['x-expected-profile-id']
      if (context.changed || (expected !== undefined && expected !== id)) {
        reply.header('X-Profile-Changed', '1')
        if (!safeMethods.includes(req.method)) {
          throw new SessionProfileError(409, 'PROFILE_ENDED', 'The active profile changed. Review your organisation and retry.')
        }
      }
    } catch (error) {
      return sendProfileError(req, reply, error)
    }
  }
}

export function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  return authenticate(req, reply, true, env.AUTH_REQUIRE_PROFILE === '1' && !req.routeOptions.config.skipProfileResolution)
}

export function requireProfileSession(req: FastifyRequest, reply: FastifyReply) {
  return authenticate(req, reply, true, false)
}

// Onboarding can create the tradie row after the user already has a session.
export function requireAuthUser(req: FastifyRequest, reply: FastifyReply) {
  return authenticate(req, reply, false, false)
}

export async function requireVerified(req: FastifyRequest, reply: FastifyReply) {
  if (!req.tradie.licenceVerified) {
    return reply.status(403).send({ error: 'Licence not verified', code: 'UNVERIFIED' })
  }
}

export async function requireABN(req: FastifyRequest, reply: FastifyReply) {
  if (!req.tradie.abnVerifiedAt) {
    return reply.status(403).send({ error: 'ABN not verified', code: 'ABN_REQUIRED' })
  }
}

export async function requireOnboarded(req: FastifyRequest, reply: FastifyReply) {
  if (!req.tradie.isOnboarded) {
    return reply.status(403).send({ error: 'Onboarding incomplete', code: 'ONBOARDING_INCOMPLETE' })
  }
}
