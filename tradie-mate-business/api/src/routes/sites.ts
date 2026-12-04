import { createHash } from 'node:crypto'
import { and, desc, eq, lt, sql } from 'drizzle-orm'
import type { FastifyPluginAsync, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { recordSiteBuild, type DB } from '@tradiemate/business-db'
import {
  customDomains, idempotencyKeys, organisationSnapshots, sites, siteVersions, templates,
} from '@tradiemate/business-db/schema'
import {
  createSiteBodySchema, publishSiteResponseSchema, rollbackSiteBodySchema, type CoreApiClient,
} from '@tradiemate/contracts'
import { parseSiteDocument, type SiteDocument, type TemplatePreset } from '@tradiemate/site-schema'
import {
  conflict, coreUnreachable, notFound, preconditionRequired, validation,
} from '../errors'
import { writePanelAudit } from '../lib/audit'

export type QueueBuildSite = (input: {
  orgId: string
  siteId: string
  versionId: string
  versionNumber: number
}) => Promise<void>

export type SitesRouteOptions = { db: DB; core: CoreApiClient; queueBuildSite?: QueueBuildSite }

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

export async function loadOrgSite(db: DB, orgId: string, siteId: string) {
  const [site] = await db
    .select()
    .from(sites)
    .where(and(eq(sites.orgId, orgId), eq(sites.id, siteId)))
    .limit(1)
  return site ?? null
}

function parseIfMatchRevision(header: string | string[] | undefined): number | undefined {
  if (!header) return undefined
  const raw = Array.isArray(header) ? header[0] : header
  const value = raw?.trim()
  if (!value) return undefined
  const asInt = Number.parseInt(value.replace(/^W\//, '').replaceAll('"', ''), 10)
  return Number.isFinite(asInt) ? asInt : undefined
}

/** ADR-0043: every draft/template/publish write requires If-Match with the known draftRevision. */
function requireIfMatchRevision(header: string | string[] | undefined): number {
  const expected = parseIfMatchRevision(header)
  if (expected === undefined) throw preconditionRequired('If-Match header is required')
  return expected
}

function requireIdempotencyKey(request: FastifyRequest): string {
  const raw = request.headers['idempotency-key']
  const key = typeof raw === 'string' ? raw.trim() : ''
  if (!key || key.length > 128) throw validation('A valid Idempotency-Key header is required')
  return key
}

function isUniqueViolation(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false
  const direct = 'code' in err ? (err as { code?: string }).code : undefined
  const nested = 'cause' in err && typeof (err as { cause?: unknown }).cause === 'object' && (err as { cause: { code?: string } }).cause
    ? (err as { cause: { code?: string } }).cause.code
    : undefined
  return direct === '23505' || nested === '23505'
}

type PublishResponse = { versionId: string; number: number; status: 'queued' }

async function claimIdempotency(
  db: DB,
  orgId: string,
  scope: string,
  key: string,
  requestHash: string,
): Promise<{ replay: PublishResponse | null }> {
  const keyFilter = and(eq(idempotencyKeys.orgId, orgId), eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key))
  await db.insert(idempotencyKeys).values({
    orgId, scope, key, requestHash, status: 'processing',
    expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
  }).onConflictDoNothing()
  const [claim] = await db.select().from(idempotencyKeys).where(keyFilter).limit(1)
  if (!claim) throw conflict('Could not claim Idempotency-Key')
  if (claim.requestHash !== requestHash) throw conflict('Idempotency-Key was used for a different request')
  if (claim.status === 'completed' && claim.response) {
    const parsed = publishSiteResponseSchema.safeParse(claim.response)
    if (parsed.success) return { replay: parsed.data }
  }
  return { replay: null }
}

async function completeIdempotency(
  db: DB,
  orgId: string,
  scope: string,
  key: string,
  response: PublishResponse,
) {
  await db.update(idempotencyKeys).set({ status: 'completed', response })
    .where(and(eq(idempotencyKeys.orgId, orgId), eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key)))
}

export const sitesRoutes: FastifyPluginAsync<SitesRouteOptions> = async (app, { db, core, queueBuildSite }) => {
  async function queuePublication(orgId: string, siteId: string, profileId: string, document: SiteDocument, rollback: boolean) {
    let snapshot
    try {
      snapshot = await core.getStorefrontSnapshot?.(orgId)
    } catch {
      throw coreUnreachable('Storefront status is temporarily unavailable')
    }
    if (!snapshot) throw coreUnreachable('Storefront status is temporarily unavailable')
    if (!snapshot.active) throw conflict('This storefront is suspended')
    const authoritative = snapshot

    return db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${'storefront:' + orgId}, 0))`)
      const [cached] = await tx.select().from(organisationSnapshots).where(eq(organisationSnapshots.orgId, orgId))
      if (cached && cached.version > authoritative.version) throw conflict('Storefront state changed. Try again.')
      const [site] = await tx.select().from(sites)
        .where(and(eq(sites.orgId, orgId), eq(sites.id, siteId))).for('update')
      if (!site) throw notFound('Site not found')
      if (site.status === 'archived' || (rollback && (site.status !== 'live' || !cached?.active
        || cached.publicationEpoch !== authoritative.publicationEpoch))) {
        throw conflict('Publish the storefront before restoring an older version')
      }

      const { flags: _flags, ...lifecycle } = authoritative
      // Seed the projection on the first publish. Existing projections advance through the
      // worker, which also schedules other affected sites.
      if (!cached) await tx.insert(organisationSnapshots).values(lifecycle)
      if (cached && (!cached.active || cached.publicationEpoch !== authoritative.publicationEpoch)) {
        if (rollback) throw conflict('Publish the storefront before restoring an older version')
        await tx.update(organisationSnapshots).set({ ...lifecycle, fetchedAt: new Date() })
          .where(eq(organisationSnapshots.orgId, orgId))
        await tx.update(sites).set({ status: 'suspended', publishedVersionId: null, desiredVersionId: null })
          .where(and(eq(sites.orgId, orgId), sql`${sites.status} <> 'archived'`))
      }

      return recordSiteBuild(tx, {
        orgId, siteId, document: rollback ? document : site.draft, publishedByProfileId: profileId,
        lifecycleVersion: cached?.active && cached.publicationEpoch === authoritative.publicationEpoch
          ? cached.version : authoritative.version,
        publicationEpoch: authoritative.publicationEpoch,
      })
    })
  }

  async function enqueueCommittedBuild(build: Awaited<ReturnType<typeof queuePublication>>) {
    try {
      await queueBuildSite?.(build)
    } catch (error) {
      app.log.warn({ versionId: build.versionId, error: error instanceof Error ? error.name : 'UnknownError' },
        'Durable site build is awaiting queue recovery')
    }
  }

  app.get('/v1/sites', async (request) => {
    const session = await app.requireSession(request)
    const rows = await db
      .select({
        id: sites.id,
        slug: sites.slug,
        templateId: sites.templateId,
        status: sites.status,
        publishedVersionId: sites.publishedVersionId,
        draftRevision: sites.draftRevision,
        updatedAt: sites.updatedAt,
      })
      .from(sites)
      .where(eq(sites.orgId, session.orgId))
    return { sites: rows }
  })

  app.get('/v1/sites/:id', async (request) => {
    const session = await app.requireSession(request)
    const { id } = request.params as { id: string }
    const site = await loadOrgSite(db, session.orgId, id)
    if (!site) throw notFound('Site not found')

    const [primary] = await db
      .select({
        hostname: customDomains.hostname,
        status: customDomains.status,
      })
      .from(customDomains)
      .where(
        and(
          eq(customDomains.orgId, session.orgId),
          eq(customDomains.siteId, id),
          eq(customDomains.isPrimary, true),
        ),
      )
      .limit(1)

    return {
      id: site.id,
      slug: site.slug,
      templateId: site.templateId,
      status: site.status,
      publishedVersionId: site.publishedVersionId,
      draftRevision: site.draftRevision,
      updatedAt: site.updatedAt.toISOString(),
      draft: site.draft,
      domainSummary: {
        primaryHostname: primary?.hostname ?? null,
        status: primary?.status ?? null,
      },
    }
  })

  app.post('/v1/sites', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    await app.requirePlan(session.orgId, 'website')
    const body = createSiteBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Invalid site input', body.error.issues)

    const tpl = await loadTemplate(db, body.data.templateId)
    if (!tpl || tpl.status !== 'live') throw notFound('Template not found')

    const doc = starterDocument(body.data.slug, tpl.preset)
    let created: {
      id: string
      slug: string
      templateId: string
      status: typeof sites.$inferSelect.status
      draftRevision: number
    }
    try {
      const [row] = await db
        .insert(sites)
        .values({ orgId: session.orgId, slug: body.data.slug, templateId: tpl.id, draft: doc })
        .returning({
          id: sites.id,
          slug: sites.slug,
          templateId: sites.templateId,
          status: sites.status,
          draftRevision: sites.draftRevision,
        })
      created = row
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict('That website address is already taken', { slug: body.data.slug })
      throw err
    }
    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'site.created',
      entity: 'site',
      entityId: created.id,
      requestId: request.id,
    })
    return created
  })

  app.put('/v1/sites/:id/draft', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    await app.requirePlan(session.orgId, 'website')
    const { id } = request.params as { id: string }
    const site = await loadOrgSite(db, session.orgId, id)
    if (!site) throw notFound('Site not found')

    const expected = requireIfMatchRevision(request.headers['if-match'])
    if (expected !== site.draftRevision) {
      throw conflict('Draft was changed in another tab', { draftRevision: site.draftRevision })
    }

    let doc: SiteDocument
    try {
      doc = parseSiteDocument(request.body)
    } catch (err) {
      throw validation('Invalid site document', err instanceof Error ? err.message : err)
    }

    const nextRevision = site.draftRevision + 1
    const updated = await db
      .update(sites)
      .set({ draft: doc, templateId: doc.templateId, draftRevision: nextRevision })
      .where(
        and(eq(sites.orgId, session.orgId), eq(sites.id, id), eq(sites.draftRevision, site.draftRevision)),
      )
      .returning({ draftRevision: sites.draftRevision })

    if (!updated[0]) {
      const fresh = await loadOrgSite(db, session.orgId, id)
      throw conflict('Draft was changed in another tab', { draftRevision: fresh?.draftRevision ?? nextRevision })
    }

    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'site.draft_saved',
      entity: 'site',
      entityId: id,
      changes: { draftRevision: updated[0].draftRevision },
      requestId: request.id,
    })
    return { ok: true as const, draftRevision: updated[0].draftRevision }
  })

  app.put('/v1/sites/:id/template', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    await app.requirePlan(session.orgId, 'website')
    const { id } = request.params as { id: string }
    const body = z.object({ templateId: z.string().min(1) }).safeParse(request.body)
    if (!body.success) throw validation('Invalid template input', body.error.issues)

    const site = await loadOrgSite(db, session.orgId, id)
    if (!site) throw notFound('Site not found')

    const expected = requireIfMatchRevision(request.headers['if-match'])
    if (expected !== site.draftRevision) {
      throw conflict('Draft was changed in another tab', { draftRevision: site.draftRevision })
    }

    const tpl = await loadTemplate(db, body.data.templateId)
    if (!tpl || tpl.status !== 'live') throw notFound('Template not found')

    const next: SiteDocument = parseSiteDocument({
      ...site.draft,
      templateId: tpl.id,
      layout: tpl.preset.sections,
    })
    const nextRevision = site.draftRevision + 1
    const [row] = await db
      .update(sites)
      .set({ draft: next, templateId: tpl.id, draftRevision: nextRevision })
      .where(and(
        eq(sites.orgId, session.orgId), eq(sites.id, id), eq(sites.draftRevision, site.draftRevision),
      ))
      .returning({ draftRevision: sites.draftRevision })

    if (!row) {
      const fresh = await loadOrgSite(db, session.orgId, id)
      throw conflict('Draft was changed in another tab', { draftRevision: fresh?.draftRevision ?? nextRevision })
    }

    return { ok: true as const, templateId: tpl.id, draftRevision: row.draftRevision }
  })

  app.post('/v1/sites/:id/publish', async (request, reply) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const { id } = request.params as { id: string }
    const expectedRevision = requireIfMatchRevision(request.headers['if-match'])
    const idempotencyKey = requireIdempotencyKey(request)

    const site = await loadOrgSite(db, session.orgId, id)
    if (!site) throw notFound('Site not found')
    if (expectedRevision !== site.draftRevision) {
      throw conflict('Draft was changed in another tab', { draftRevision: site.draftRevision })
    }

    const tpl = await loadTemplate(db, site.templateId)
    if (!tpl || tpl.status !== 'live') throw notFound('Template not found')

    await app.requirePublishPlan(session.orgId, tpl.id, tpl.tier)

    const scope = `site.publish:${session.orgId}:${id}`
    const requestHash = createHash('sha256').update(`${id}:${expectedRevision}`).digest('hex')
    const { replay } = await claimIdempotency(db, session.orgId, scope, idempotencyKey, requestHash)
    if (replay) {
      reply.code(202)
      return replay
    }

    const build = await queuePublication(session.orgId, id, session.profileId, site.draft, false)
    await enqueueCommittedBuild(build)
    const response: PublishResponse = {
      versionId: build.versionId, number: build.versionNumber, status: 'queued',
    }

    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'site.published',
      entity: 'site',
      entityId: id,
      changes: { versionId: response.versionId, number: response.number, draftRevision: expectedRevision },
      requestId: request.id,
    })
    await completeIdempotency(db, session.orgId, scope, idempotencyKey, response)

    reply.code(202)
    return response
  })

  /**
   * POST /v1/sites/:id/rollback: copy an earlier version's document into a new version and queue a build.
   * History stays append-only; the draft is left untouched so the user keeps their work in progress.
   */
  app.post('/v1/sites/:id/rollback', async (request, reply) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const { id } = request.params as { id: string }
    const body = rollbackSiteBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Invalid rollback body', body.error.issues)
    const idempotencyKey = requireIdempotencyKey(request)

    const site = await loadOrgSite(db, session.orgId, id)
    if (!site) throw notFound('Site not found')

    const [source] = await db
      .select({ id: siteVersions.id, number: siteVersions.number, document: siteVersions.document, buildStatus: siteVersions.buildStatus })
      .from(siteVersions)
      .where(and(eq(siteVersions.orgId, session.orgId), eq(siteVersions.siteId, id), eq(siteVersions.id, body.data.versionId)))
      .limit(1)
    if (!source) throw notFound('Version not found')

    // The old version may use a different (possibly paid) template than the site does now.
    const tpl = await loadTemplate(db, source.document.templateId ?? site.templateId)
    if (!tpl || tpl.status !== 'live') throw notFound('Template not found')
    // Same gate as publish: rolling back is a publish of older content.
    await app.requirePublishPlan(session.orgId, tpl.id, tpl.tier)

    const scope = `site.rollback:${session.orgId}:${id}`
    const requestHash = createHash('sha256').update(body.data.versionId).digest('hex')
    const { replay } = await claimIdempotency(db, session.orgId, scope, idempotencyKey, requestHash)
    if (replay) {
      reply.code(202)
      return replay
    }

    const build = await queuePublication(session.orgId, id, session.profileId, source.document, true)
    await enqueueCommittedBuild(build)
    const response: PublishResponse = {
      versionId: build.versionId, number: build.versionNumber, status: 'queued',
    }

    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'site.rolled_back',
      entity: 'site',
      entityId: id,
      changes: {
        fromVersionId: source.id, fromNumber: source.number,
        versionId: response.versionId, number: response.number,
      },
      requestId: request.id,
    })
    await completeIdempotency(db, session.orgId, scope, idempotencyKey, response)

    reply.code(202)
    return response
  })
  app.get('/v1/sites/:id/versions', async (request) => {
    const session = await app.requireSession(request)
    const { id } = request.params as { id: string }
    const site = await loadOrgSite(db, session.orgId, id)
    if (!site) throw notFound('Site not found')

    const query = z
      .object({
        limit: z.coerce.number().int().min(1).max(100).default(50),
        cursor: z.string().uuid().optional(),
      })
      .safeParse(request.query)
    if (!query.success) throw validation('Invalid query', query.error.issues)

    // Keyset paging on version number, newest first (ADR-0042 D15).
    let before: number | undefined
    if (query.data.cursor) {
      const [anchor] = await db
        .select({ number: siteVersions.number })
        .from(siteVersions)
        .where(and(eq(siteVersions.orgId, session.orgId), eq(siteVersions.siteId, id), eq(siteVersions.id, query.data.cursor)))
        .limit(1)
      if (!anchor) throw validation('Invalid cursor')
      before = anchor.number
    }

    const rows = await db
      .select({
        id: siteVersions.id,
        number: siteVersions.number,
        status: siteVersions.buildStatus,
        createdAt: siteVersions.queuedAt,
        builtAt: siteVersions.builtAt,
        buildError: siteVersions.buildError,
      })
      .from(siteVersions)
      .where(and(
        eq(siteVersions.orgId, session.orgId),
        eq(siteVersions.siteId, id),
        before === undefined ? undefined : lt(siteVersions.number, before),
      ))
      .orderBy(desc(siteVersions.number))
      .limit(query.data.limit + 1)

    const items = rows.map((r) => ({
      id: r.id,
      number: r.number,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      builtAt: r.builtAt?.toISOString() ?? null,
      buildError: r.buildError,
    }))

    const page = items.slice(0, query.data.limit)
    const nextCursor = items.length > query.data.limit ? page[page.length - 1]?.id ?? null : null
    return { items: page, nextCursor }
  })
}
