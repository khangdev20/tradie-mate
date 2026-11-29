import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { timingSafeEqual } from 'node:crypto'
import { env } from '../../config/env'
import { OutboxService } from '../../services/outbox.service'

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
  fastify.addHook('preHandler', async (request: FastifyRequest, reply: FastifyReply) => {
    const configured = env.INTERNAL_SERVICE_TOKEN
    if (!configured) {
      return reply.status(503).send({
        success: false,
        error: { code: 'INTERNAL_API_DISABLED', message: 'Internal API not configured.' },
      })
    }
    const header = request.headers.authorization ?? ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : ''
    if (!token || !tokensMatch(token, configured)) {
      return reply.status(401).send({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Invalid service token.' },
      })
    }
    if (!ipAllowed(request.ip)) {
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
}
