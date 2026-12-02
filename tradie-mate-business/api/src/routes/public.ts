import { and, eq, ne, or, sql } from 'drizzle-orm'
import type { FastifyPluginAsync } from 'fastify'
import { createHash } from 'node:crypto'
import {
  publicEnquiryBodySchema,
  publicTrackBodySchema,
} from '@tradiemate/contracts'
import type { DB } from '@tradiemate/business-db'
import { customDomains, enquiries, sites, trafficDaily, trafficEvents } from '@tradiemate/business-db/schema'
import { notFound, rateLimited, validation } from '../errors'
import { createRateLimiter } from '../lib/rate-limit'
import { uuidV7 } from '../lib/uuid-v7'

export type PublicRouteOptions = { db: DB }

const enquiryLimiter = createRateLimiter({ limit: 5, windowMs: 60 * 60_000 })
const trackLimiter = createRateLimiter({ limit: 120, windowMs: 60 * 60_000 })

const BOT_UA = /bot|crawl|spider|slurp|facebookexternalhit|preview|wget|curl|python-requests/i

function hashIp(ip: string | undefined): string {
  // Never store raw IP — daily-salted hash only.
  const salt = new Date().toISOString().slice(0, 10)
  return createHash('sha256').update(`${salt}:${ip ?? 'unknown'}`).digest('hex').slice(0, 32)
}

async function resolveSiteByHostname(db: DB, hostnameRaw: string) {
  const hostname = hostnameRaw.trim().toLowerCase()
  const [domain] = await db
    .select({
      orgId: customDomains.orgId,
      siteId: customDomains.siteId,
    })
    .from(customDomains)
    .where(and(eq(customDomains.hostname, hostname), ne(customDomains.status, 'removed')))
    .limit(1)
  if (domain) return domain

  // Free subdomain: {slug}.tradiemate.site or exact slug match for local/dev.
  const slug = hostname.split('.')[0] ?? hostname
  const [site] = await db
    .select({ orgId: sites.orgId, siteId: sites.id })
    .from(sites)
    .where(or(eq(sites.slug, hostname), eq(sites.slug, slug)))
    .limit(1)
  return site ? { orgId: site.orgId, siteId: site.siteId } : null
}

export const publicRoutes: FastifyPluginAsync<PublicRouteOptions> = async (app, { db }) => {
  app.post('/public/enquiries', async (request, reply) => {
    const body = publicEnquiryBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Invalid enquiry', body.error.issues)

    const site = await resolveSiteByHostname(db, body.data.hostname)
    if (!site) throw notFound('Site not found')

    const origin = typeof request.headers.origin === 'string' ? request.headers.origin : ''
    if (origin) {
      try {
        const originHost = new URL(origin).hostname.toLowerCase()
        if (originHost !== body.data.hostname.toLowerCase() && !originHost.endsWith(`.${body.data.hostname.toLowerCase()}`)) {
          // Allow same-site publishing hosts; reject obvious cross-origin spam.
          const allowed = await resolveSiteByHostname(db, originHost)
          if (!allowed || allowed.siteId !== site.siteId) {
            throw validation('Origin does not match site hostname')
          }
        }
      } catch (err) {
        if (err && typeof err === 'object' && 'code' in err) throw err
        throw validation('Invalid origin')
      }
    }

    const visitorKey = body.data.visitorHash ?? hashIp(request.ip)
    const limited = enquiryLimiter.check(`enquiry:${site.siteId}:${visitorKey}`)
    if (!limited.ok) {
      reply.header('Retry-After', String(limited.retryAfterSec))
      throw rateLimited('Too many enquiries', { retryAfterSec: limited.retryAfterSec })
    }

    const [created] = await db
      .insert(enquiries)
      .values({
        orgId: site.orgId,
        siteId: site.siteId,
        name: body.data.name,
        phone: body.data.phone,
        message: body.data.message,
        email: body.data.email,
        kind: body.data.kind,
        preferredTime: body.data.preferredTime ? new Date(body.data.preferredTime) : null,
        source: body.data.source ?? 'direct',
        pagePath: body.data.pagePath,
        status: 'new',
      })
      .returning({ id: enquiries.id })

    // Do not echo phone/email/name back beyond id+status.
    return { id: created.id, status: 'new' as const }
  })

  app.post('/public/track', async (request, reply) => {
    const ua = typeof request.headers['user-agent'] === 'string' ? request.headers['user-agent'] : ''
    if (BOT_UA.test(ua)) {
      return { ok: true as const }
    }

    const body = publicTrackBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Invalid track event', body.error.issues)

    const site = await resolveSiteByHostname(db, body.data.hostname)
    if (!site) throw notFound('Site not found')

    const limited = trackLimiter.check(`track:${site.siteId}:${body.data.visitorHash}`)
    if (!limited.ok) {
      reply.header('Retry-After', String(limited.retryAfterSec))
      throw rateLimited('Too many track events', { retryAfterSec: limited.retryAfterSec })
    }

    const occurredAt = new Date()
    await db.insert(trafficEvents).values({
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

    await db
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
}
