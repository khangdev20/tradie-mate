import { eq } from 'drizzle-orm'
import type { FastifyPluginAsync } from 'fastify'
import type { DB } from '@tradiemate/business-db'
import { templates } from '@tradiemate/business-db/schema'

export type TemplatesRouteOptions = { db: DB }

/**
 * GET /v1/templates (ADR-0009 / spec): list template live, kèm tier, giá, và org đã sở hữu chưa.
 * Owned = template free, hoặc flag template:<id> bật trong entitlements của org.
 */
export const templatesRoutes: FastifyPluginAsync<TemplatesRouteOptions> = async (app, { db }) => {
  app.get('/v1/templates', async (request) => {
    const session = await app.requireSession(request)
    await app.requirePlan(session.orgId, 'website')
    const flags = await app.getFreshFlags(session.orgId)

    const rows = await db
      .select({
        id: templates.id,
        name: templates.name,
        trades: templates.trades,
        tier: templates.tier,
        stripePriceId: templates.stripePriceId,
        previewImages: templates.previewImages,
      })
      .from(templates)
      .where(eq(templates.status, 'live'))

    return {
      templates: rows.map((t) => ({
        ...t,
        owned: t.tier === 'free' || app.planFlagOn(flags, `template:${t.id}`),
      })),
    }
  })
}
