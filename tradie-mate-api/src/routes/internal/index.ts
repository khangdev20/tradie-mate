import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { timingSafeEqual } from 'node:crypto'
import { env } from '../../config/env'
import { OutboxService } from '../../services/outbox.service'
import { auth } from '../../config/auth'
import { findAuthAccount, sendProfileError } from '../../middleware/auth.middleware'
import { resolveSessionProfile, SessionProfileError } from '../../services/session-profile.service'

/**
 * Internal API for the business service (ADR-0007).
 * Uses two layers of protection independently of user auth middleware:
 *   1. Constant-time bearer token comparison (INTERNAL_SERVICE_TOKEN).
 *   2. Optional IP/CIDR allowlist via INTERNAL_IP_ALLOWLIST.
 * Returns only flags and omits PII.
 */

function tokensMatch(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  if (ab.length !== bb.length) return false
  return timingSafeEqual(ab, bb)
}

function ipAllowed(ip: string | undefined): boolean {
  const list = (env.INTERNAL_IP_ALLOWLIST ?? '').trim()
  if (!list) return true // allowlist disabled
  if (!ip) return false
  // Match IP strings directly. Advanced CIDR matching is left to the network layer or reverse proxy.
  return list.split(',').map((s) => s.trim()).includes(ip)
}

export async function internalRoutes(fastify: FastifyInstance) {
  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    reply.header('Cache-Control', 'no-store')
    const configured = env.INTERNAL_SERVICE_TOKEN
    if (!configured) {
      return reply.status(503).send({
        success: false,
        error: { code: 'INTERNAL_API_DISABLED', message: 'Internal API not configured.' },
      })
    }
    const header = request.headers.authorization ?? ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : ''
    const next = env.INTERNAL_SERVICE_TOKEN_NEXT
    const currentMatch = !!token && tokensMatch(token, configured)
    const nextMatch = !!token && !!next && tokensMatch(token, next)
    if (!currentMatch && !nextMatch) {
      request.log.warn({ requestId: request.id, reason: 'INVALID_SERVICE_TOKEN' }, 'Internal request refused')
      return reply.status(401).send({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Invalid service token.', reason: 'INVALID_SERVICE_TOKEN' },
      })
    }
    if (!ipAllowed(request.ip)) {
      request.log.warn({ requestId: request.id, reason: 'IP_NOT_ALLOWED' }, 'Internal request refused')
      return reply.status(403).send({
        success: false,
        error: { code: 'IP_NOT_ALLOWED', message: 'Caller IP not allowed.' },
      })
    }
  })

  /**
   * GET /internal/orgs/:id/entitlements
   * Source of truth for an org's plan entitlements. Business fetches them when its cache is empty or stale.
   */
  fastify.get<{ Params: { id: string } }>('/orgs/:id/entitlements', async (request, reply) => {
    const resolved = await OutboxService.resolveOrgEntitlements(request.params.id)
    if (!resolved) {
      return reply.status(404).send({
        success: false,
        error: { code: 'ORG_NOT_FOUND', message: 'Organisation not found.' },
      })
    }
    return reply.send({ success: true, data: resolved })
  })

  fastify.post<{ Body: { kind: 'cookie' | 'bearer'; credential: string } }>('/sessions/resolve', {
    schema: {
      body: {
        type: 'object', required: ['kind', 'credential'],
        properties: {
          kind: { type: 'string', enum: ['cookie', 'bearer'] },
          credential: { type: 'string', minLength: 1, maxLength: 16384 },
        },
      },
    },
  }, async (request, reply) => {
    const { kind, credential } = request.body
    try {
      const invalid = new SessionProfileError(401, 'UNAUTHORIZED', 'Invalid or expired token')
      if (/[\x00-\x1f\x7f-\uffff]/.test(credential) || (kind === 'bearer' && /[\s,]/.test(credential))) throw invalid
      const headers = kind === 'bearer'
        ? new Headers({ authorization: `Bearer ${credential}` })
        : new Headers({ cookie: credential })
      const { response } = await auth.api.getSession({
        headers, returnHeaders: true, query: { disableRefresh: true, disableCookieCache: true },
      })
      if (!response?.session || !response.user) throw invalid
      const account = await findAuthAccount(response.user.id)
      if (!account) throw new SessionProfileError(403, 'PROFILE_ENDED', 'Profile access ended', 'ACCOUNT_MISSING')
      if (!account.isActive) throw new SessionProfileError(403, 'ACCOUNT_INACTIVE', 'Account inactive')
      const { activeProfile, expiresAt, changed } = await resolveSessionProfile(response.session, account.id)
      if (changed) reply.header('X-Profile-Changed', '1')
      return {
        success: true,
        data: { accountId: account.id, profileId: activeProfile.id, orgId: activeProfile.orgId,
          role: activeProfile.role, expiresAt: expiresAt.toISOString() },
      }
    } catch (error) {
      return sendProfileError(request, reply, error, true)
    }
  })
}
