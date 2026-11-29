import { FastifyReply, FastifyRequest } from 'fastify'
import { eq } from 'drizzle-orm'
import { auth } from '../config/auth'
import { fromNodeHeaders } from 'better-auth/node'
import { db } from '../config/db'
import { tradies } from '../db/schema/tradies'
import { env } from '../config/env'

async function resolveUser(request: FastifyRequest): Promise<{ id: string; email: string | null } | null> {
  const token = request.headers.authorization?.replace('Bearer ', '')

  if (env.NODE_ENV === 'development' && token?.startsWith('mock-token')) {
    return { id: '00000000-0000-0000-0000-000000000000', email: 'test@tradiemate.com' }
  }

  const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) })
  if (!session?.user) return null
  return { id: session.user.id, email: session.user.email ?? null }
}

export const requireAuth = async (request: FastifyRequest, reply: FastifyReply) => {
  const token = request.headers.authorization?.replace('Bearer ', '')
  if (!token) {
    return reply.status(401).send({ error: 'Authentication required' })
  }

  const user = await resolveUser(request)
  if (!user) {
    return reply.status(401).send({ error: 'Invalid token' })
  }

  const [tradie] = await db
    .select()
    .from(tradies)
    .where(eq(tradies.authUserId, user.id))
    .limit(1)

  if (!tradie) {
    return reply.status(403).send({ error: 'Tradie profile not found', code: 'TRADIE_NOT_FOUND' })
  }

  if (!tradie.isActive) {
    return reply.status(403).send({ error: 'Account is inactive', code: 'ACCOUNT_INACTIVE' })
  }

  request.user = user as any
  request.tradie = tradie
}

export const requireABN = async (request: FastifyRequest, reply: FastifyReply) => {
  if (!request.tradie.abnVerifiedAt) {
    return reply.status(403).send({ error: 'ABN verification required', code: 'ABN_REQUIRED' })
  }
}

export const requireVerified = async (request: FastifyRequest, reply: FastifyReply) => {
  if (!request.tradie.licenceVerified) {
    return reply.status(403).send({ error: 'Licence verification required', code: 'UNVERIFIED' })
  }
}

export const requireOnboarded = async (request: FastifyRequest, reply: FastifyReply) => {
  if (!request.tradie.isOnboarded) {
    return reply.status(403).send({ error: 'Onboarding incomplete', code: 'ONBOARDING_INCOMPLETE' })
  }
}
