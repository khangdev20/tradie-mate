import { createHash } from 'node:crypto'
import { and, eq, gte, sql } from 'drizzle-orm'
import type { FastifyPluginAsync, FastifyRequest } from 'fastify'
import { z } from 'zod'
import {
  assignJobBodySchema,
  cursorQuerySchema,
  listCustomersQuerySchema,
  listInvoicesQuerySchema,
  listQuotesQuerySchema,
  listReviewsQuerySchema,
  replyToReviewBodySchema,
  reportsQuerySchema,
  scheduleQuerySchema,
  updateCustomerNotesBodySchema,
  type CoreApiClient,
  type CoreCallContext,
} from '@tradiemate/contracts'
import type { DB } from '@tradiemate/business-db'
import { enquiries, sites, siteVersions, trafficDaily } from '@tradiemate/business-db/schema'
import { forbiddenRole, mapCoreFailure, validation } from '../errors'
import { canSeeMoney, redactCustomer, redactCustomerJob, redactOverview } from '../lib/role-redaction'

export type FacadeRouteOptions = { db: DB; core: CoreApiClient }

const WRITE_ROLES = ['owner', 'manager'] as const
const idSchema = z.string().uuid()

function parse<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, input: unknown, what: string): T {
  const result = schema.safeParse(input)
  if (!result.success) throw validation(`Invalid ${what}`, result.error.issues)
  return result.data
}

function paramId(request: FastifyRequest, name = 'id'): string {
  return parse(idSchema, (request.params as Record<string, string>)[name], name)
}

/**
 * Idempotency-Key from the client, else a deterministic key from `seed`.
 * Seeds for repeatable sends (nudge/remind) include an hour bucket so a double-click dedupes
 * without blocking a legitimate resend later.
 */
export function idempotencyKeyFor(request: FastifyRequest, seed: string): string {
  const raw = request.headers['idempotency-key']
  const header = typeof raw === 'string' ? raw.trim() : ''
  if (header) {
    if (header.length > 128) throw validation('Idempotency-Key is too long')
    return header
  }
  return createHash('sha256').update(seed).digest('hex')
}

const hourBucket = () => Math.floor(Date.now() / 3_600_000)

async function viaCore<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call()
  } catch (err) {
    throw mapCoreFailure(err)
  }
}

/**
 * Facade routes (ADR-0035 §6 / ADR-0036): Core owns the data, the Panel reads and writes through CoreApiClient only.
 * Business never touches core tables. Core errors surface through mapCoreFailure.
 */
export const facadeRoutes: FastifyPluginAsync<FacadeRouteOptions> = async (app, { db, core }) => {
  const ctxOf = (request: FastifyRequest, profileId: string): CoreCallContext => ({
    actorProfileId: profileId,
    requestId: request.id,
  })

  // —— Overview: core money/today/needs-attention + Native counts ——
  app.get('/v1/overview', async (request) => {
    const session = await app.requireSession(request)

    const since = new Date(Date.now() - 6 * 24 * 60 * 60_000).toISOString().slice(0, 10)
    // Traffic days are UTC days, so "this month" is the UTC month to date (ADR-0042 B3 known limit).
    const monthStart = `${new Date().toISOString().slice(0, 8)}01`
    const [coreOverview, newEnquiries, totalEnquiries, views, live, month, published] = await Promise.all([
      viaCore(() => core.getOverview(session.orgId)),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(enquiries)
        .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.status, 'new'))),
      db.select({ n: sql<number>`count(*)::int` }).from(enquiries).where(eq(enquiries.orgId, session.orgId)),
      db
        .select({ n: sql<number>`coalesce(sum(${trafficDaily.visits}), 0)::int` })
        .from(trafficDaily)
        .where(and(eq(trafficDaily.orgId, session.orgId), gte(trafficDaily.day, since))),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(sites)
        .where(and(eq(sites.orgId, session.orgId), eq(sites.status, 'live'))),
      db
        .select({
          views: sql<number>`coalesce(sum(${trafficDaily.visits}), 0)::int`,
          requests: sql<number>`coalesce(sum(${trafficDaily.requests}), 0)::int`,
        })
        .from(trafficDaily)
        .where(and(eq(trafficDaily.orgId, session.orgId), gte(trafficDaily.day, monthStart))),
      db
        .select({ at: sql<Date | null>`max(${siteVersions.publishedAt})` })
        .from(siteVersions)
        .where(eq(siteVersions.orgId, session.orgId)),
    ])
    const lastPublished = published[0]?.at

    return {
      core: redactOverview(session.role, coreOverview),
      native: {
        enquiriesNew: Number(newEnquiries[0]?.n ?? 0),
        enquiriesTotal: Number(totalEnquiries[0]?.n ?? 0),
        viewsLast7Days: Number(views[0]?.n ?? 0),
        sitesLive: Number(live[0]?.n ?? 0),
        viewsThisMonth: Number(month[0]?.views ?? 0),
        requestsThisMonth: Number(month[0]?.requests ?? 0),
        lastPublishedAt: lastPublished ? new Date(lastPublished).toISOString() : null,
      },
    }
  })

  // —— Customers ——
  app.get('/v1/customers', async (request) => {
    const session = await app.requireSession(request)
    const query = parse(listCustomersQuerySchema, request.query, 'query')
    // Filtering by who owes would show money to a role that may not see it (ADR-0042 B2).
    if (query.owing && !canSeeMoney(session.role)) throw forbiddenRole('Only the owner can filter customers by what they owe')
    const page = await viaCore(() => core.listCustomers(session.orgId, query))
    return { ...page, items: page.items.map((customer) => redactCustomer(session.role, customer)) }
  })

  app.get('/v1/customers/:id', async (request) => {
    const session = await app.requireSession(request)
    const id = paramId(request)
    return redactCustomer(session.role, await viaCore(() => core.getCustomer(session.orgId, id)))
  })

  /** Customer history (ADR-0042 B1): jobs and invoices, invoice amounts hidden from managers. */
  app.get('/v1/customers/:id/jobs', async (request) => {
    const session = await app.requireSession(request)
    const id = paramId(request)
    const query = parse(cursorQuerySchema, request.query, 'query')
    const page = await viaCore(() => core.listCustomerJobs(session.orgId, id, query))
    return { ...page, items: page.items.map((job) => redactCustomerJob(session.role, job)) }
  })

  app.put('/v1/customers/:id/notes', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const id = paramId(request)
    const body = parse(updateCustomerNotesBodySchema, request.body, 'notes body')
    const key = idempotencyKeyFor(request, `customer.notes:${session.orgId}:${id}:${body.notes}`)
    return viaCore(() => core.updateCustomerNotes(session.orgId, id, body.notes, key, ctxOf(request, session.profileId)))
  })

  // —— Payments: owner only, reads and the reminder (ADR-0037 route table, ADR-0042 D11) ——
  app.get('/v1/payments/summary', async (request) => {
    const session = await app.requireRole(request, ['owner'])
    return viaCore(() => core.getPaymentsSummary(session.orgId))
  })

  app.get('/v1/payments/invoices', async (request) => {
    const session = await app.requireRole(request, ['owner'])
    const query = parse(listInvoicesQuerySchema, request.query, 'query')
    return viaCore(() => core.listInvoices(session.orgId, query))
  })

  app.post('/v1/payments/invoices/:id/remind', async (request) => {
    const session = await app.requireRole(request, ['owner'])
    const id = paramId(request)
    const key = idempotencyKeyFor(request, `invoice.remind:${session.orgId}:${id}:${hourBucket()}`)
    return viaCore(() => core.remindInvoice(session.orgId, id, key, ctxOf(request, session.profileId)))
  })

  // —— Reports (owner) ——
  app.get('/v1/reports', async (request) => {
    const session = await app.requireRole(request, ['owner'])
    const query = parse(reportsQuerySchema, request.query, 'query')
    return viaCore(() => core.getReports(session.orgId, query))
  })

  // —— Quotes ——
  app.get('/v1/quotes/summary', async (request) => {
    const session = await app.requireSession(request)
    return viaCore(() => core.getQuotesSummary(session.orgId))
  })

  app.get('/v1/quotes', async (request) => {
    const session = await app.requireSession(request)
    const query = parse(listQuotesQuerySchema, request.query, 'query')
    return viaCore(() => core.listQuotes(session.orgId, query))
  })

  app.post('/v1/quotes/nudge', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const key = idempotencyKeyFor(request, `quotes.nudge:${session.orgId}:${hourBucket()}`)
    return viaCore(() => core.nudgeQuotes(session.orgId, key, ctxOf(request, session.profileId)))
  })

  // —— Reviews ——
  app.get('/v1/reviews/summary', async (request) => {
    const session = await app.requireSession(request)
    return viaCore(() => core.getReviewsSummary(session.orgId))
  })

  app.get('/v1/reviews', async (request) => {
    const session = await app.requireSession(request)
    const query = parse(listReviewsQuerySchema, request.query, 'query')
    return viaCore(() => core.listReviews(session.orgId, query))
  })

  app.put('/v1/reviews/:id/reply', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const id = paramId(request)
    const body = parse(replyToReviewBodySchema, request.body, 'reply body')
    const key = idempotencyKeyFor(request, `review.reply:${session.orgId}:${id}:${body.reply}`)
    return viaCore(() => core.replyToReview(session.orgId, id, body.reply, key, ctxOf(request, session.profileId)))
  })

  // —— Schedule ——
  app.get('/v1/schedule', async (request) => {
    const session = await app.requireSession(request)
    const query = parse(scheduleQuerySchema, request.query, 'query')
    return viaCore(() => core.getSchedule(session.orgId, query))
  })

  app.put('/v1/jobs/:id/assignment', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const id = paramId(request)
    const body = parse(assignJobBodySchema, request.body, 'assignment body')
    const key = idempotencyKeyFor(request, `job.assign:${session.orgId}:${id}:${body.profileId}:${body.day}`)
    return viaCore(() => core.assignJob(session.orgId, id, body, key, ctxOf(request, session.profileId)))
  })
}
