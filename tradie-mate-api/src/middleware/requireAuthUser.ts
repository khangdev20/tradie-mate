import { FastifyReply, FastifyRequest } from 'fastify'
import { eq } from 'drizzle-orm'
import { auth } from '../config/auth'
import { fromNodeHeaders } from 'better-auth/node'
import { db } from '../config/db'
import { tradies } from '../db/schema/tradies'
import { env } from '../config/env'

/**
 * requireAuthUser requires a valid session and allows an optional tradie record.
 * Used by onboarding routes after OTP verification and before the tradie profile is created.
 *
 * Always set request.user. Set request.tradie when available.
 */
export const requireAuthUser = async (request: FastifyRequest, reply: FastifyReply) => {
  const token = request.headers.authorization?.replace('Bearer ', '')
  if (!token) {
    return reply.status(401).send({
      success: false,
      error: 'Authentication required',
      code: 'AUTH_REQUIRED',
    })
  }

  let user: { id: string; email: string | null } | null = null

  if (env.NODE_ENV === 'development' && token.startsWith('mock-token')) {
    user = { id: '00000000-0000-0000-0000-000000000000', email: 'test@tradiemate.com' }
  } else {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) })
    user = session?.user ? { id: session.user.id, email: session.user.email ?? null } : null
  }

  if (!user) {
    return reply.status(401).send({
      success: false,
      error: 'Invalid token',
      code: 'INVALID_TOKEN',
    })
  }

  request.user = user as any

  const [tradie] = await db
    .select()
    .from(tradies)
    .where(eq(tradies.authUserId, user.id))
    .limit(1)

  if (tradie) {
    request.tradie = tradie
  }
}
