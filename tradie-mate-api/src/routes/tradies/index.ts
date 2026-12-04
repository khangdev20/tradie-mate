import { z } from 'zod'
import { organisations } from '../../db/schema/teams'
import { requireTenant } from '../../utils/tenant'
import { AppError } from '../../utils/errors'
import { FastifyInstance } from 'fastify'
import { registerTradieHandler, getDashboardStatsHandler } from './handler'
import { registerTradieSchema } from './schema'
import { requireAuth } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { tradies } from '../../db/schema/tradies'
import { and, eq } from 'drizzle-orm'

export async function tradieRoutes(fastify: FastifyInstance) {
  fastify.post('/register', { 
    schema: registerTradieSchema,
    preHandler: [requireAuth] 
  }, registerTradieHandler)

  fastify.get('/dashboard', {
    preHandler: [requireAuth]
  }, getDashboardStatsHandler)

  fastify.patch('/profile/storefront', { preHandler: [requireAuth] }, async (request) => {
    const { orgId, accountId, role } = requireTenant(request)
    if (role !== 'owner') throw new AppError('Only the organisation owner can update public details.', 403, 'FORBIDDEN')
    const input = z.object({
      name: z.string().trim().min(1).max(120).optional(),
      publicPhone: z.string().trim().regex(/^\+?[0-9 ()-]{5,24}$/).nullable().optional(),
      publicAddress: z.string().trim().min(1).max(240).nullable().optional(),
      showPublicAbn: z.boolean().optional(),
    }).strict().safeParse(request.body)
    if (!input.success) throw new AppError('Invalid public business details.', 422, 'VALIDATION')
    const [updated] = await db.update(organisations).set({ ...input.data, updatedAt: new Date() })
      .where(and(eq(organisations.id, orgId), eq(organisations.ownerId, accountId)))
      .returning({ id: organisations.id })
    if (!updated) throw new AppError('Organisation not found.', 404, 'ORG_NOT_FOUND')
    return { success: true, data: updated }
  })

  fastify.patch('/profile/public', {
    preHandler: [requireAuth],
  }, async (request: any) => {
    const tradieId = request.tradie.id
    const { slug, enabled } = request.body as { slug?: string; enabled?: boolean }

    const updates: Record<string, unknown> = { updatedAt: new Date() }
    if (slug !== undefined) updates.publicProfileSlug = slug.toLowerCase().replace(/[^a-z0-9-]/g, '-')
    if (enabled !== undefined) updates.publicProfileEnabled = enabled

    const [updated] = await db
      .update(tradies)
      .set(updates)
      .where(eq(tradies.id, tradieId))
      .returning({
        publicProfileSlug: tradies.publicProfileSlug,
        publicProfileEnabled: tradies.publicProfileEnabled,
      })

    return { success: true, data: updated }
  })
}

