import type { FastifyPluginAsync, FastifyRequest } from 'fastify'
import fp from 'fastify-plugin'
import type { BusinessSession, SessionRole, SessionVerifier } from '@tradiemate/auth'
import { requireRole as roleAllowed } from '@tradiemate/auth'
import { forbiddenRole, unauthorized } from '../errors'

export type SessionPluginOptions = { verifier: SessionVerifier }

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

  app.decorate('requireSession', async (request: FastifyRequest): Promise<BusinessSession> => {
    if (request.session) return request.session
    const cookie = request.headers.cookie
    const auth = request.headers.authorization
    const bearer = auth?.startsWith('Bearer ') ? auth.slice('Bearer '.length) : undefined
    const session = await opts.verifier.verify({ cookie, bearer })
    if (!session) throw unauthorized()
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
    requireSession(request: FastifyRequest): Promise<BusinessSession>
    requireRole(request: FastifyRequest, allowed: SessionRole[]): Promise<BusinessSession>
  }
}

export const sessionPlugin = fp(plugin, { name: 'session' })
