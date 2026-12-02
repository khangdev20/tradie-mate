import { and, eq, ne, sql } from 'drizzle-orm'
import type { FastifyPluginAsync } from 'fastify'
import { createHash, randomBytes } from 'node:crypto'
import { createDomainBodySchema } from '@tradiemate/contracts'
import type { DB } from '@tradiemate/business-db'
import { customDomains, domainChecks, idempotencyKeys } from '@tradiemate/business-db/schema'
import { conflict, notFound, rateLimited, validation } from '../errors'
import { writePanelAudit } from '../lib/audit'
import { createRateLimiter } from '../lib/rate-limit'
import { loadOrgSite } from './sites'

export type DomainsRouteOptions = { db: DB }

const OWNER = ['owner'] as const
const verifyLimiter = createRateLimiter({ limit: 10, windowMs: 60 * 60_000 })

function dnsRecordsFor(hostname: string, token: string) {
  return [
    { type: 'A' as const, name: '@', value: '203.0.113.10' },
    { type: 'TXT' as const, name: '_tradiemate', value: `tm-verify=${token}` },
  ].map((r) => (r.name === '@' ? { ...r, name: hostname } : { ...r, name: `${r.name}.${hostname}` }))
}

function toDomainDto(row: typeof customDomains.$inferSelect) {
  const token = row.verificationToken ?? ''
  return {
    id: row.id,
    hostname: row.hostname,
    status: row.status,
    sslStatus: row.sslStatus,
    errorCode: row.errorCode,
    isPrimary: row.isPrimary,
    dnsRecords: row.status === 'removed' ? [] : dnsRecordsFor(row.hostname, token),
    lastCheckedAt: row.lastCheckedAt?.toISOString() ?? null,
    verifiedAt: row.verifiedAt?.toISOString() ?? null,
  }
}

export const domainsRoutes: FastifyPluginAsync<DomainsRouteOptions> = async (app, { db }) => {
  app.get('/v1/sites/:id/domains', async (request) => {
    const session = await app.requireSession(request)
    const { id } = request.params as { id: string }
    const site = await loadOrgSite(db, session.orgId, id)
    if (!site) throw notFound('Site not found')

    const rows = await db
      .select()
      .from(customDomains)
      .where(
        and(eq(customDomains.orgId, session.orgId), eq(customDomains.siteId, id), ne(customDomains.status, 'removed')),
      )

    return { items: rows.map(toDomainDto) }
  })

  app.post('/v1/sites/:id/domains', async (request) => {
    const session = await app.requireRole(request, [...OWNER])
    await app.getFreshFlags(session.orgId)
    await app.requirePlan(session.orgId, 'website')

    const { id } = request.params as { id: string }
    const site = await loadOrgSite(db, session.orgId, id)
    if (!site) throw notFound('Site not found')

    const body = createDomainBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Invalid domain', body.error.issues)

    const idempotencyKey = request.headers['idempotency-key']
    const key = typeof idempotencyKey === 'string' ? idempotencyKey.trim() : ''
    if (key) {
      const scope = `domain.connect:${session.orgId}:${id}`
      const requestHash = createHash('sha256').update(JSON.stringify(body.data)).digest('hex')
      const [existing] = await db
        .select()
        .from(idempotencyKeys)
        .where(and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key)))
        .limit(1)
      if (existing?.status === 'completed' && existing.response) {
        return existing.response
      }
      if (!existing) {
        await db.insert(idempotencyKeys).values({
          orgId: session.orgId,
          scope,
          key,
          requestHash,
          status: 'processing',
          expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
        })
      }
    }

    const token = randomBytes(12).toString('hex')
    let created
    try {
      ;[created] = await db
        .insert(customDomains)
        .values({
          orgId: session.orgId,
          siteId: id,
          hostname: body.data.hostname,
          status: 'pending',
          verificationToken: token,
          isPrimary: false,
        })
        .returning()
    } catch {
      throw conflict('That domain is already connected', { hostname: body.data.hostname })
    }

    const dto = toDomainDto(created)
    if (key) {
      await db
        .update(idempotencyKeys)
        .set({ status: 'completed', response: dto })
        .where(
          and(
            eq(idempotencyKeys.scope, `domain.connect:${session.orgId}:${id}`),
            eq(idempotencyKeys.key, key),
          ),
        )
    }

    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'domain.connected',
      entity: 'custom_domain',
      entityId: created.id,
      requestId: request.id,
    })

    return dto
  })

  app.post('/v1/sites/:id/domains/:domainId/verify', async (request, reply) => {
    const session = await app.requireRole(request, [...OWNER])
    await app.requirePlan(session.orgId, 'website')
    const { id, domainId } = request.params as { id: string; domainId: string }

    const limited = verifyLimiter.check(`${session.orgId}:${domainId}`)
    if (!limited.ok) {
      reply.header('Retry-After', String(limited.retryAfterSec))
      throw rateLimited('Domain verify is rate limited', { retryAfterSec: limited.retryAfterSec })
    }

    const [row] = await db
      .select()
      .from(customDomains)
      .where(
        and(
          eq(customDomains.orgId, session.orgId),
          eq(customDomains.siteId, id),
          eq(customDomains.id, domainId),
          ne(customDomains.status, 'removed'),
        ),
      )
      .limit(1)
    if (!row) throw notFound('Domain not found')

    // Without live DNS/Cloudflare in this ADR: record a check and move to verifying.
    await db.insert(domainChecks).values({
      orgId: session.orgId,
      domainId: row.id,
      dnsOk: false,
      sslOk: false,
      errorCode: 'pending_dns',
    })

    const [updated] = await db
      .update(customDomains)
      .set({ status: 'verifying', lastCheckedAt: new Date(), errorCode: 'pending_dns' })
      .where(and(eq(customDomains.orgId, session.orgId), eq(customDomains.id, domainId)))
      .returning()

    return toDomainDto(updated)
  })

  app.put('/v1/sites/:id/domains/:domainId/primary', async (request) => {
    const session = await app.requireRole(request, [...OWNER])
    await app.requirePlan(session.orgId, 'website')
    const { id, domainId } = request.params as { id: string; domainId: string }

    const [row] = await db
      .select()
      .from(customDomains)
      .where(
        and(
          eq(customDomains.orgId, session.orgId),
          eq(customDomains.siteId, id),
          eq(customDomains.id, domainId),
          ne(customDomains.status, 'removed'),
        ),
      )
      .limit(1)
    if (!row) throw notFound('Domain not found')

    await db
      .update(customDomains)
      .set({ isPrimary: false })
      .where(and(eq(customDomains.orgId, session.orgId), eq(customDomains.siteId, id)))

    const [updated] = await db
      .update(customDomains)
      .set({ isPrimary: true })
      .where(and(eq(customDomains.orgId, session.orgId), eq(customDomains.id, domainId)))
      .returning()

    return toDomainDto(updated)
  })

  app.delete('/v1/sites/:id/domains/:domainId', async (request) => {
    const session = await app.requireRole(request, [...OWNER])
    await app.requirePlan(session.orgId, 'website')
    const { id, domainId } = request.params as { id: string; domainId: string }

    const [updated] = await db
      .update(customDomains)
      .set({ status: 'removed', isPrimary: false, updatedAt: sql`now()` })
      .where(
        and(
          eq(customDomains.orgId, session.orgId),
          eq(customDomains.siteId, id),
          eq(customDomains.id, domainId),
          ne(customDomains.status, 'removed'),
        ),
      )
      .returning()

    if (!updated) throw notFound('Domain not found')

    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'domain.removed',
      entity: 'custom_domain',
      entityId: domainId,
      requestId: request.id,
    })

    return toDomainDto(updated)
  })
}
