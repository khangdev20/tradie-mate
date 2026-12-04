import type { FastifyRequest } from 'fastify'
import { AppError } from './errors'

export function requireTenant(request: FastifyRequest) {
  const context = request.authProfileContext
  if (!context) throw new AppError('An active organisation profile is required.', 403, 'PROFILE_REQUIRED')
  return context
}
