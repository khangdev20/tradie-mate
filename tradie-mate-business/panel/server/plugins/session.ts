import { bindTenant } from '@tradiemate/contracts/tenant-db'
import type { FastifyPluginAsync, FastifyRequest } from 'fastify'
import fp from 'fastify-plugin'
import type { BusinessSession, SessionRole, SessionVerifier } from '@tradiemate/auth'
import { requireRole as roleAllowed } from '@tradiemate/auth'
import { ApiError, coreUnreachable, forbiddenRole, unauthorized } from '../errors'

export type SessionPluginOptions = { verifier: SessionVerifier; panelOrigin?: string }
const safeMethods = ['GET', 'HEAD', 'OPTIONS']

declare module 'fastify' {
  interface FastifyRequest {
    session?: BusinessSession
  }
}

/**
 * Session plugin (ADR-0009 / spec): read the Better Auth cookie or the app's bearer token,
 * call core through SessionVerifier, and set request.session. Core handles JWT verification.
 */
const plugin: FastifyPluginAsync<SessionPluginOptions> = async (app, opts) => {
  app.decorateRequest('session', undefined)

  app.decorate('requireSession', async (request: FastifyRequest, fresh = false): Promise<BusinessSession> => {
    if (request.session) return request.session
    const cookie = request.headers.cookie
    const auth = request.headers.authorization
    const bearer = auth?.match(/^Bearer ([^\s,]+)$/i)?.[1]
    if (auth !== undefined && !bearer) throw unauthorized()
    const credential = bearer ?? cookie
    if (!credential) throw unauthorized()
    const write = !safeMethods.includes(request.method)
    if (write && !bearer && (!opts.panelOrigin || request.headers.origin !== opts.panelOrigin)) {
      throw new ApiError('FORBIDDEN_ORIGIN', 'This origin may not change Business data')
    }
    const result = await opts.verifier.verify({ kind: bearer ? 'bearer' : 'cookie', credential }, { fresh: fresh || write })
    if (result.outcome === 'unavailable') throw coreUnreachable('Could not check your session with Core. Try again.')
    if (result.outcome === 'forbidden') throw forbiddenRole('Your current profile cannot access this panel.')
    if (result.outcome !== 'verified') throw unauthorized()
    const { session, profileChanged } = result
    if (write && (profileChanged || request.headers['x-expected-profile-id'] !== session.profileId)) {
      throw new ApiError('PROFILE_CHANGED', 'Your active profile changed. Review your site and try again.')
    }
    if (!roleAllowed(session, ['owner', 'manager'])) {
      throw forbiddenRole('Ask your business owner for manager access.')
    }
    bindTenant(session.orgId)
    request.session = session
    return session
  })

  app.decorate(
    'requireRole',
    async (request: FastifyRequest, allowed: SessionRole[]): Promise<BusinessSession> => {
      const session = await app.requireSession(request)
      if (!roleAllowed(session, allowed)) throw forbiddenRole()
      return session
    },
  )
}

declare module 'fastify' {
  interface FastifyInstance {
    requireSession(request: FastifyRequest, fresh?: boolean): Promise<BusinessSession>
    requireRole(request: FastifyRequest, allowed: SessionRole[]): Promise<BusinessSession>
  }
}

export const sessionPlugin = fp(plugin, { name: 'session' })
