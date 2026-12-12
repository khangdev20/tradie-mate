import { and, eq, sql } from 'drizzle-orm'
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify'
import type { Readable } from 'node:stream'
import { publicEnquiryBodySchema, publicTrackBodySchema, type CoreApiClient } from '@tradiemate/contracts'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import type { BusinessTransaction, DB } from '@tradiemate/business-db'
import { enquiries, sites, siteVersions, trafficDaily, trafficEvents } from '@tradiemate/business-db/schema'
import { ApiError, coreUnreachable, notFound, rateLimited, validation } from '../errors'
import type { PublicLimit } from '../lib/storefront-rate-limit'
import { uuidV7 } from '../lib/uuid-v7'

type Site = { orgId: string; siteId: string }
export type ReadPublishedObject = (key: string) => Promise<{ body: Readable | ReadableStream<Uint8Array>; contentType: string } | null>
export type PublicRouteOptions = {
  db: DB
  core: CoreApiClient
  platformSuffix: string
  limit?: PublicLimit
  clientIp?: () => string | undefined
  readPublishedObject?: ReadPublishedObject
}

const BOT_UA = /bot|crawl|spider|slurp|facebookexternalhit|preview|wget|curl|python-requests/i

function normalizeHost(raw: string) {
  const host = raw.trim().toLowerCase().replace(/\.$/, '')
  if (host.length > 253 || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host)) return null
  return host
}

async function resolveSite(db: DB, raw: string, suffix: string): Promise<Site | null> {
  const host = normalizeHost(raw)
  if (!host) return null
  const [row] = await db.execute<{ org_id: string; site_id: string }>(
    sql`select * from app_private.public_site(${host}, ${suffix})`,
  )
  return row ? { orgId: row.org_id, siteId: row.site_id } : null
}

async function loadPublished(db: DB | BusinessTransaction, site: Site, lock = false) {
  const query = db.select({
    id: siteVersions.id, prefix: siteVersions.r2Prefix, epoch: siteVersions.publicationEpoch,
  }).from(sites).innerJoin(siteVersions, and(
    eq(siteVersions.orgId, sites.orgId), eq(siteVersions.siteId, sites.id), eq(siteVersions.id, sites.publishedVersionId),
  )).where(and(eq(sites.id, site.siteId), eq(sites.orgId, site.orgId), eq(sites.status, 'live'),
    eq(siteVersions.buildStatus, 'succeeded'))).limit(1)
  const [published] = await (lock ? query.for('share', { of: sites }) : query)
  if (!published?.prefix) throw notFound('Site unavailable')
  return published
}

function unavailable(reply: FastifyReply, status: 404 | 503) {
  const message = status === 503 ? 'Please try again shortly.' : 'This site is currently unavailable.'
  if (status === 503) reply.header('Retry-After', '5')
  return reply.code(status).type('text/html; charset=utf-8').send(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Site unavailable</title></head><body><main><h1>Site unavailable</h1><p>${message}</p></main></body></html>`,
  )
}

export const publicRoutes: FastifyPluginAsync<PublicRouteOptions> = async (app, opts) => {
  const { db, core, platformSuffix, limit, clientIp, readPublishedObject } = opts
  app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string', bodyLimit: 16_384 },
    (_request, body, done) => {
      const fields = Object.fromEntries(new URLSearchParams(String(body)))
      if (!fields.email) delete fields.email
      done(null, fields)
    })
  app.addHook('onRequest', async (_request, reply) => { reply.header('Cache-Control', 'private, no-store, max-age=0') })

  async function siteFor(request: FastifyRequest, hostname?: string) {
    const site = await resolveSite(db, request.hostname, platformSuffix)
    if (!site) throw notFound('Site unavailable')
    const hints = hostname ? [hostname] : []
    if (request.headers.origin) {
      try {
        const origin = new URL(request.headers.origin)
        if (!['http:', 'https:'].includes(origin.protocol)) throw new Error()
        hints.push(origin.hostname)
      } catch {
        throw validation('Invalid origin')
      }
    }
    for (const hint of hints) {
      if (normalizeHost(hint) === normalizeHost(request.hostname)) continue
      const other = await resolveSite(db, hint, platformSuffix)
      if (!other || other.siteId !== site.siteId) throw validation('Hostname does not match the site')
    }
    return site
  }

  async function authorize(site: Site, epoch: number) {
    let status
    try {
      status = await core.getStorefrontStatus?.(site.orgId)
    } catch {
      throw coreUnreachable('Site status is temporarily unavailable')
    }
    if (!status) throw coreUnreachable('Site status is temporarily unavailable')
    if (!status.active || status.publicationEpoch !== epoch) throw notFound('Site unavailable')
  }

  async function rateCheck(request: FastifyRequest, reply: FastifyReply, site: Site, kind: 'enquiry' | 'track') {
    let retryAfterSec
    try {
      const ip = clientIp ? clientIp() : request.ip
      if (!limit || !ip) throw new Error('Storefront rate limit unavailable')
      retryAfterSec = await limit(kind, site.siteId, ip)
    } catch {
      reply.header('Retry-After', '5')
      throw new ApiError('TEMPORARILY_UNAVAILABLE', 'Please try again shortly')
    }
    if (retryAfterSec) throw rateLimited('Too many requests', { retryAfterSec })
  }

  async function serve(request: FastifyRequest<{ Params: { '*': string } }>, reply: FastifyReply) {
    try {
      const site = await siteFor(request)
      const published = await withTenant(site.orgId, () => loadPublished(db, site))
      await authorize(site, published.epoch)
      const key = request.params?.['*'] || 'index.html'
      if (key.split('/').some((part) => !/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(part))) {
        return unavailable(reply, 404)
      }
      const object = await readPublishedObject?.(published.prefix + key)
      if (!object) return unavailable(reply, 404)
      return reply.header('X-Content-Type-Options', 'nosniff').type(object.contentType).send(object.body)
    } catch (error) {
      if (error instanceof ApiError && ['NOT_FOUND', 'VALIDATION'].includes(error.code)) return unavailable(reply, 404)
      request.log.warn({ error: error instanceof Error ? error.name : 'UnknownError' }, 'Storefront delivery unavailable')
      return unavailable(reply, 503)
    }
  }

  if (readPublishedObject) {
    app.get<{ Params: { '*': string } }>('/', serve)
    app.get<{ Params: { '*': string } }>('/*', serve)
  }

  app.post('/public/enquiries', async (request, reply) => {
    const body = publicEnquiryBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Invalid enquiry', body.error.issues)
    const site = await siteFor(request, body.data.hostname)
    await rateCheck(request, reply, site, 'enquiry')

    const receipt = await withTenant(site.orgId, async () => {
      const published = await loadPublished(db, site)
      try {
        await authorize(site, published.epoch)
      } catch (error) {
        if (error instanceof ApiError && error.statusCode === 503) reply.header('Retry-After', '5')
        throw error
      }
      return db.transaction(async (tx) => {
        const live = await loadPublished(tx, site, true)
        if (live.epoch !== published.epoch) throw notFound('Site unavailable')
        const [created] = await tx.insert(enquiries).values({
          orgId: site.orgId, siteId: site.siteId, name: body.data.name, phone: body.data.phone,
          message: body.data.message, email: body.data.email, kind: body.data.kind,
          preferredTime: body.data.preferredTime ? new Date(body.data.preferredTime) : null,
          source: body.data.source ?? 'direct', pagePath: body.data.pagePath, status: 'new',
        }).returning({ id: enquiries.id })
        return { id: created.id, status: 'new' as const }
      })
    })
    if (request.headers['content-type']?.startsWith('application/x-www-form-urlencoded')) {
      return reply.type('text/html; charset=utf-8').send(
        '<!doctype html><html lang="en"><title>Enquiry sent</title><main><h1>Enquiry sent</h1><a href="/">Return to the site</a></main></html>',
      )
    }
    return receipt
  })

  app.post('/public/track', async (request, reply) => {
    if (BOT_UA.test(request.headers['user-agent'] ?? '')) return { ok: true as const }
    const body = publicTrackBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Invalid track event', body.error.issues)
    const site = await siteFor(request, body.data.hostname)
    await rateCheck(request, reply, site, 'track')
    return withTenant(site.orgId, async () => {
      const published = await loadPublished(db, site)
      await authorize(site, published.epoch)
      return db.transaction(async (tx) => {
        const live = await loadPublished(tx, site, true)
        if (live.epoch !== published.epoch) throw notFound('Site unavailable')
        const occurredAt = new Date()
        await tx.insert(trafficEvents).values({
          id: uuidV7(),
          orgId: site.orgId,
          siteId: site.siteId,
          occurredAt,
          kind: body.data.kind,
          path: body.data.path,
          source: body.data.source ?? 'direct',
          device: body.data.device,
          visitorHash: body.data.visitorHash,
        })

        // Bump traffic_daily for summary queries (org timezone approximated as UTC day).
        const day = occurredAt.toISOString().slice(0, 10)
        const source = body.data.source ?? 'direct'
        const visitInc = body.data.kind === 'view' ? 1 : 0
        const callInc = body.data.kind === 'call_tap' ? 1 : 0
        const requestInc = body.data.kind === 'quote_request' ? 1 : 0
        const bookingInc = body.data.kind === 'booking' ? 1 : 0

        await tx
          .insert(trafficDaily)
          .values({
            orgId: site.orgId,
            siteId: site.siteId,
            day,
            source,
            visits: visitInc,
            calls: callInc,
            requests: requestInc,
            bookings: bookingInc,
            pageViews: visitInc,
            uniqueVisitors: 0,
            quoteRequests: requestInc,
            paidOnlineCents: 0n,
          })
          .onConflictDoUpdate({
            target: [trafficDaily.orgId, trafficDaily.siteId, trafficDaily.day, trafficDaily.source],
            set: {
              visits: sql`${trafficDaily.visits} + ${visitInc}`,
              calls: sql`${trafficDaily.calls} + ${callInc}`,
              requests: sql`${trafficDaily.requests} + ${requestInc}`,
              bookings: sql`${trafficDaily.bookings} + ${bookingInc}`,
              pageViews: sql`${trafficDaily.pageViews} + ${visitInc}`,
              quoteRequests: sql`${trafficDaily.quoteRequests} + ${requestInc}`,
              updatedAt: sql`now()`,
            },
          })

        return { ok: true as const }
      })
    })
  })
}
