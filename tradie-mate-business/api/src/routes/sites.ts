import { and, eq, sql } from 'drizzle-orm'
import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import type { DB } from '@tradiemate/business-db'
import { sites, siteVersions, templates } from '@tradiemate/business-db/schema'
import { parseSiteDocument, type SiteDocument, type TemplatePreset } from '@tradiemate/site-schema'
import { notFound, validation } from '../errors'

export type QueueBuildSite = (input: {
  orgId: string
  siteId: string
  versionId: string
  versionNumber: number
}) => Promise<void>

export type SitesRouteOptions = { db: DB; queueBuildSite?: QueueBuildSite }

const WRITE_ROLES = ['owner', 'manager'] as const

/** Initialise a SiteDocument v2 from the template preset. The tradie fills in the empty content later. */
function starterDocument(slug: string, preset: TemplatePreset): SiteDocument {
  return parseSiteDocument({
    schemaVersion: 2,
    slug,
    templateId: preset.templateId,
    layout: preset.sections,
    themeOverrides: {},
    content: {},
  })
}

async function loadTemplate(db: DB, templateId: string) {
  const [t] = await db
    .select({ id: templates.id, tier: templates.tier, preset: templates.preset, status: templates.status })
    .from(templates)
    .where(eq(templates.id, templateId))
    .limit(1)
  return t ?? null
}

async function loadOrgSite(db: DB, orgId: string, siteId: string) {
  const [site] = await db
    .select()
    .from(sites)
    .where(and(eq(sites.orgId, orgId), eq(sites.id, siteId)))
    .limit(1)
  return site ?? null
}

export const sitesRoutes: FastifyPluginAsync<SitesRouteOptions> = async (app, { db, queueBuildSite }) => {
  // GET /v1/sites — list the org's sites
  app.get('/v1/sites', async (request) => {
    const session = await app.requireSession(request)
    const rows = await db
      .select({
        id: sites.id,
        slug: sites.slug,
        templateId: sites.templateId,
        status: sites.status,
        publishedVersionId: sites.publishedVersionId,
        updatedAt: sites.updatedAt,
      })
      .from(sites)
      .where(eq(sites.orgId, session.orgId))
    return { sites: rows }
  })

  // POST /v1/sites — create an org site with a starter document from the template
  app.post('/v1/sites', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    await app.requirePlan(session.orgId, 'website')
    const body = z.object({ slug: z.string().min(1), templateId: z.string().min(1) }).safeParse(request.body)
    if (!body.success) throw validation('Invalid site input', body.error.issues)

    const tpl = await loadTemplate(db, body.data.templateId)
    if (!tpl || tpl.status !== 'live') throw notFound('Template not found')

    const doc = starterDocument(body.data.slug, tpl.preset)
    const [created] = await db
      .insert(sites)
      .values({ orgId: session.orgId, slug: body.data.slug, templateId: tpl.id, draft: doc })
      .returning({ id: sites.id, slug: sites.slug, templateId: sites.templateId, status: sites.status })
    return created
  })

  // PUT /v1/sites/:id/draft — save the draft after parsing it as v2
  app.put('/v1/sites/:id/draft', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    await app.requirePlan(session.orgId, 'website')
    const { id } = request.params as { id: string }
    const site = await loadOrgSite(db, session.orgId, id)
    if (!site) throw notFound('Site not found')

    let doc: SiteDocument
    try {
      doc = parseSiteDocument(request.body)
    } catch (err) {
      throw validation('Invalid site document', err instanceof Error ? err.message : err)
    }
    await db
      .update(sites)
      .set({ draft: doc, templateId: doc.templateId })
      .where(and(eq(sites.orgId, session.orgId), eq(sites.id, id)))
    return { ok: true }
  })

  // PUT /v1/sites/:id/template — switch templates, replacing the layout and preserving content and themeOverrides.
  // Allow switching to unpurchased paid templates for preview.
  app.put('/v1/sites/:id/template', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    await app.requirePlan(session.orgId, 'website')
    const { id } = request.params as { id: string }
    const body = z.object({ templateId: z.string().min(1) }).safeParse(request.body)
    if (!body.success) throw validation('Invalid template input', body.error.issues)

    const site = await loadOrgSite(db, session.orgId, id)
    if (!site) throw notFound('Site not found')
    const tpl = await loadTemplate(db, body.data.templateId)
    if (!tpl || tpl.status !== 'live') throw notFound('Template not found')

    const next: SiteDocument = parseSiteDocument({
      ...site.draft,
      templateId: tpl.id,
      layout: tpl.preset.sections, // replace the layout
      // keep content and themeOverrides from the previous draft
    })
    await db
      .update(sites)
      .set({ draft: next, templateId: tpl.id })
      .where(and(eq(sites.orgId, session.orgId), eq(sites.id, id)))
    return { ok: true, templateId: tpl.id }
  })

  // POST /v1/sites/:id/publish — check plan flags (website and template:<id> for paid templates), create a version, and queue the build
  app.post('/v1/sites/:id/publish', async (request, reply) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const { id } = request.params as { id: string }
    const site = await loadOrgSite(db, session.orgId, id)
    if (!site) throw notFound('Site not found')
    const tpl = await loadTemplate(db, site.templateId)
    if (!tpl || tpl.status !== 'live') throw notFound('Template not found')

    // require fresh flags and block on PLAN_REQUIRED / TEMPLATE_REQUIRED / CORE_UNREACHABLE
    await app.requirePublishPlan(session.orgId, tpl.id, tpl.tier)

    const [{ next }] = await db
      .select({
        next: sql<number>`coalesce(max(${siteVersions.number}), 0) + 1`,
      })
      .from(siteVersions)
      .where(and(eq(siteVersions.orgId, session.orgId), eq(siteVersions.siteId, id)))

    const [version] = await db
      .insert(siteVersions)
      .values({ orgId: session.orgId, siteId: id, number: next, document: site.draft })
      .returning({ id: siteVersions.id, number: siteVersions.number })

    if (queueBuildSite) {
      await queueBuildSite({
        orgId: session.orgId,
        siteId: id,
        versionId: version.id,
        versionNumber: version.number,
      })
    }
    reply.code(202)
    return { versionId: version.id, number: version.number, status: 'queued' }
  })
}
