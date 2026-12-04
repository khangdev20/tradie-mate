import type { FastifyReply, FastifyRequest } from 'fastify'
import { bindTenant, withTenant } from '@tradiemate/contracts/tenant-db'
import { resolveApiKey, requireScope, type ResolvedApiKey } from '../services/api-key.service'
import type { PartnerScope } from '@tradiemate/contracts'
import { AppError } from '../utils/errors'

declare module 'fastify' {
  interface FastifyRequest {
    partnerKey?: ResolvedApiKey
  }
}

export async function requirePartnerAuth(request: FastifyRequest, _reply: FastifyReply) {
  const key = await resolveApiKey(request.headers.authorization)
  bindTenant(key.orgId)
  request.partnerKey = key
}

export function requirePartnerScope(scope: PartnerScope) {
  return async (request: FastifyRequest) => {
    if (!request.partnerKey) {
      throw new AppError('Partner API key required.', 401, 'UNAUTHORIZED')
    }
    requireScope(request.partnerKey, scope)
  }
}

/** Run a handler inside the partner key's tenant ALS scope (for nested DB work). */
export function withPartnerTenant<T>(request: FastifyRequest, run: () => T): T {
  const orgId = request.partnerKey?.orgId
  if (!orgId) throw new AppError('Partner API key required.', 401, 'UNAUTHORIZED')
  return withTenant(orgId, run)
}
