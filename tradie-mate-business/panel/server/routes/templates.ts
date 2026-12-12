import { createHash } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import type { FastifyPluginAsync } from 'fastify'
import type { DB } from '@tradiemate/business-db'
import { templates } from '@tradiemate/business-db/schema'
import type { CoreApiClient } from '@tradiemate/contracts'
import { conflict, mapCoreFailure, notFound, validation } from '../errors'
import { writePanelAudit } from '../lib/audit'

export type TemplatesRouteOptions = { db: DB; core: CoreApiClient; panelOrigin?: string }

/**
 * GET /v1/templates (ADR-0009 / spec): list live templates with tier, price, and org ownership.
 * A template is owned if it is free or if template:<id> is enabled in the org's entitlements.
 */
export const templatesRoutes: FastifyPluginAsync<TemplatesRouteOptions> = async (app, { db, core, panelOrigin }) => {
  app.get('/v1/templates', async (request) => {
    const session = await app.requireSession(request)
    await app.requirePlan(session.orgId, 'website')
    const flags = await app.getFreshFlags(session.orgId)

    // ADR-0042 B3: price, currency, an optional description from the preset JSON (no column),
    // and `current` when one of this org's sites uses the template. The Stripe price id stays server-side.
    const rows = await db
      .select({
        id: templates.id,
        name: templates.name,
        trades: templates.trades,
        tier: templates.tier,
        previewImages: templates.previewImages,
        priceCents: templates.priceCents,
        currency: templates.currency,
        description: sql<string | null>`${templates.preset}->>'description'`,
        // The outer table is named in full: a lone column would bind to the inner `sites` row.
        current: sql<boolean>`exists (select 1 from sites s where s.org_id = ${session.orgId}
          and s.template_id = "templates"."id" and s.status <> 'archived')`,
      })
      .from(templates)
      .where(eq(templates.status, 'live'))
      .orderBy(templates.sortOrder, templates.name)

    return {
      templates: rows.map((t) => ({
        ...t,
        description: t.description ?? null,
        current: t.current === true,
        owned: t.tier === 'free' || app.planFlagOn(flags, `template:${t.id}`),
      })),
    }
  })

  /**
   * POST /v1/templates/:id/checkout (owner only): start a one-time template purchase on core.
   * The entitlement arrives later through core's entitlements.changed event; nothing is granted here.
   */
  app.post('/v1/templates/:id/checkout', async (request) => {
    const session = await app.requireRole(request, ['owner'])
    const { id } = request.params as { id: string }
    if (!id || id.length > 120) throw validation('Invalid template id')
    if (!panelOrigin) throw validation('Checkout is not configured for this environment')

    const [tpl] = await db
      .select({ id: templates.id, tier: templates.tier, status: templates.status, priceCents: templates.priceCents })
      .from(templates)
      .where(eq(templates.id, id))
      .limit(1)
    if (!tpl || tpl.status !== 'live') throw notFound('Template not found')
    if (tpl.tier === 'free') throw conflict('This template is free')

    const flags = await app.getFreshFlags(session.orgId)
    if (app.planFlagOn(flags, `template:${tpl.id}`)) throw conflict('You already own this template')

    const rawKey = request.headers['idempotency-key']
    const header = typeof rawKey === 'string' ? rawKey.trim() : ''
    if (header.length > 128) throw validation('Idempotency-Key is too long')
    const idempotencyKey = header || createHash('sha256').update(`template.checkout:${session.orgId}:${tpl.id}`).digest('hex')

    let url: string | undefined
    try {
      const started = await core.startPayment({
        purpose: 'template',
        orgId: session.orgId,
        templateId: tpl.id,
        successUrl: `${panelOrigin}/dashboard/templates?checkout=success&template=${encodeURIComponent(tpl.id)}`,
        cancelUrl: `${panelOrigin}/dashboard/templates?checkout=cancelled&template=${encodeURIComponent(tpl.id)}`,
        amountCents: tpl.priceCents > 0 ? tpl.priceCents : undefined,
        idempotencyKey,
      })
      url = started.url
    } catch (err) {
      throw mapCoreFailure(err)
    }
    if (!url) throw mapCoreFailure(new Error('Core did not return a checkout URL'))

    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'template.checkout_started',
      entity: 'template',
      changes: { templateId: tpl.id },
      requestId: request.id,
    })

    return { url }
  })
}
