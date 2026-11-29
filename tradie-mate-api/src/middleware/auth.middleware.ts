// src/middleware/auth.middleware.ts
import { db } from '../config/db'
import { tradies } from '../db/schema'
import { eq } from 'drizzle-orm'
import { auth } from '../config/auth'
import { fromNodeHeaders } from 'better-auth/node'
import type { FastifyRequest, FastifyReply } from 'fastify'

/**
 * Get the Better Auth session from the request's bearer token or cookie.
 * Return the user or null. Mock tokens are supported in development.
 */
async function resolveUser(req: FastifyRequest): Promise<{ id: string; email: string | null } | null> {
  const authHeader = req.headers.authorization
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : authHeader

  // Development mock token for quick testing without a real OTP.
  if (process.env.NODE_ENV === 'development' && token?.startsWith('mock-token')) {
    const [testTradie] = await db
      .select()
      .from(tradies)
      .where(eq(tradies.email, 'test@tradiemate.com'))
      .limit(1)
    if (testTradie) {
      return { id: testTradie.authUserId, email: testTradie.email }
    }
  }

  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) })
  if (!session?.user) return null
  return { id: session.user.id, email: session.user.email ?? null }
}

export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  const authHeader = req.headers.authorization
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : authHeader

  if (!token) {
    return reply.status(401).send({ error: 'Missing token', code: 'UNAUTHORIZED' })
  }

  const user = await resolveUser(req)
  if (!user) {
    return reply.status(401).send({ error: 'Invalid or expired token', code: 'UNAUTHORIZED' })
  }

  const [tradie] = await db
    .select()
    .from(tradies)
    .where(eq(tradies.authUserId, user.id))
    .limit(1)

  if (!tradie) {
    return reply.status(403).send({ error: 'Tradie profile not found', code: 'FORBIDDEN' })
  }

  if (!tradie.isActive) {
    return reply.status(403).send({ error: 'Account inactive', code: 'INACTIVE' })
  }

  req.user = user as any
  req.tradie = tradie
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
