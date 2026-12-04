import { withTenant } from '@tradiemate/contracts/tenant-db'
import { getStorefrontStatus, getStorefrontSnapshot, readOrgDirectory } from '../../services/storefront.service'
import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { timingSafeEqual } from 'node:crypto'
import type { ZodType } from 'zod'
import {
  assignJobBodySchema,
  createJobFromEnquiryBodySchema,
  createJobFromEnquiryResponseSchema,
  cursorPageSchema,
  cursorQuerySchema,
  customerDetailSchema,
  customerJobSchema,
  customerSummarySchema,
  invoiceListItemSchema,
  listCustomersQuerySchema,
  listInvoicesQuerySchema,
  listQuotesQuerySchema,
  listReviewsQuerySchema,
  nudgeQuotesResponseSchema,
  okResponseSchema,
  overviewSchema,
  panelContextResponseSchema,
  paymentsSummarySchema,
  quoteListItemSchema,
  quotesSummarySchema,
  remindInvoiceResponseSchema,
  replyToReviewBodySchema,
  reportsQuerySchema,
  reportsSummarySchema,
  reviewListItemSchema,
  reviewsSummarySchema,
  scheduleQuerySchema,
  scheduleResponseSchema,
  sendSmsBodySchema,
  sendSmsResponseSchema,
  startPaymentBodySchema,
  startPaymentResponseSchema,
  updateCustomerNotesBodySchema,
} from '@tradiemate/contracts'
import { env } from '../../config/env'
import { OutboxService } from '../../services/outbox.service'
import { auth } from '../../config/auth'
import { findAuthAccount, sendProfileError } from '../../middleware/auth.middleware'
import { resolveSessionProfile, SessionProfileError } from '../../services/session-profile.service'
import { InternalOrgService, type ResolvedOrg } from '../../services/internal-org.service'
import { InternalFacadeService } from '../../services/internal-facade.service'
import { InternalAuditService, InternalIdempotency } from '../../services/internal-audit.service'
import { JobFromEnquiryService } from '../../services/job-from-enquiry.service'
import { sendTransactionalSms } from '../../services/sms.service'
import { InternalPaymentService } from '../../services/internal-payment.service'
import { AppError } from '../../utils/errors'

/**
 * Internal API for the business service (ADR-0007, ADR-0036 Internal API v2).
 * Protections:
 *   1. Constant-time bearer token comparison (INTERNAL_SERVICE_TOKEN / _NEXT).
 *   2. Optional IP allowlist via INTERNAL_IP_ALLOWLIST.
 *   3. Org-scoped routes; writes require Idempotency-Key and write audit_log.
 */

function tokensMatch(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  if (ab.length !== bb.length) return false
  return timingSafeEqual(ab, bb)
}

function ipAllowed(ip: string | undefined): boolean {
  const list = (env.INTERNAL_IP_ALLOWLIST ?? '').trim()
  if (!list) return true
  if (!ip) return false
  return list.split(',').map((s) => s.trim()).includes(ip)
}

function requestIdOf(request: FastifyRequest): string {
  const header = request.headers['x-request-id']
  if (typeof header === 'string' && header.trim()) return header.trim().slice(0, 128)
  return request.id
}

function actorProfileId(request: FastifyRequest): string | null {
  const header = request.headers['x-actor-profile-id']
  return typeof header === 'string' && /^[0-9a-f-]{36}$/i.test(header) ? header : null
}

function requireIdempotencyKey(request: FastifyRequest): string {
  const raw = request.headers['idempotency-key']
  const key = typeof raw === 'string' ? raw.trim() : ''
  if (!key || key.length > 128) {
    throw new AppError('Idempotency-Key header is required.', 422, 'VALIDATION')
  }
  return key
}


const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function requireUuid(value: string, what: string): string {
  if (!UUID_RE.test(value)) throw new AppError(`Invalid ${what}.`, 422, 'VALIDATION')
  return value
}

function parseOrThrow<T>(schema: ZodType<T, any, any>, input: unknown, what: string): T {
  const parsed = schema.safeParse(input)
  if (!parsed.success) throw new AppError(`Invalid ${what}.`, 422, 'VALIDATION', parsed.error.issues)
  return parsed.data
}

/**
 * Idempotency-Key + audit_log wrapper for Facade writes (ADR-0036).
 * Replays return the stored response without re-running side effects (SMS, writes).
 */
async function idempotentWrite<T>(
  request: FastifyRequest,
  org: ResolvedOrg,
  opts: {
    name: string
    entityId?: string
    hashPayload: unknown
    schema: ZodType<T, any, any>
    run: () => Promise<T>
    audit: { action: string; entity: string; entityId?: string; changes?: (data: T) => Record<string, unknown> }
  },
): Promise<T> {
  const key = requireIdempotencyKey(request)
  const scope = `internal.${opts.name}:${org.orgId}${opts.entityId ? `:${opts.entityId}` : ''}`
  const existing = await InternalIdempotency.begin({
    orgId: org.orgId,
    scope,
    key,
    requestHash: InternalIdempotency.hashRequest(opts.hashPayload),
  })
  if (existing.hit) return opts.schema.parse(existing.response)

  try {
    const data = opts.schema.parse(await opts.run())
    await InternalIdempotency.complete(scope, key, data)
    await InternalAuditService.write({
      orgId: org.orgId,
      action: opts.audit.action,
      entity: opts.audit.entity,
      entityId: opts.audit.entityId ?? opts.entityId,
      requestId: requestIdOf(request),
      profileId: actorProfileId(request),
      changes: opts.audit.changes?.(data),
    })
    return data
  } catch (err) {
    await InternalIdempotency.fail(scope, key)
    throw err
  }
}

export async function internalRoutes(fastify: FastifyInstance) {
  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    reply.header('Cache-Control', 'no-store')
    const configured = env.INTERNAL_SERVICE_TOKEN
    if (!configured) {
      return reply.status(503).send({
        success: false,
        error: { code: 'INTERNAL_API_DISABLED', message: 'Internal API not configured.' },
      })
    }
    const header = request.headers.authorization ?? ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : ''
    const next = env.INTERNAL_SERVICE_TOKEN_NEXT
    const currentMatch = !!token && tokensMatch(token, configured)
    const nextMatch = !!token && !!next && tokensMatch(token, next)
    if (!currentMatch && !nextMatch) {
      request.log.warn({ requestId: requestIdOf(request), reason: 'INVALID_SERVICE_TOKEN' }, 'Internal request refused')
      return reply.status(401).send({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Invalid service token.', reason: 'INVALID_SERVICE_TOKEN' },
      })
    }
    if (!ipAllowed(request.ip)) {
      request.log.warn({ requestId: requestIdOf(request), reason: 'IP_NOT_ALLOWED' }, 'Internal request refused')
      return reply.status(403).send({
        success: false,
        error: { code: 'IP_NOT_ALLOWED', message: 'Caller IP not allowed.' },
      })
    }
  })

  fastify.addHook('onRequest', async (request) => {
    request.log.info({
      requestId: requestIdOf(request),
      route: request.routeOptions.url,
      method: request.method,
    }, 'internal.request')
  })

  /**
   * GET /internal/orgs/:id/entitlements
   */
  fastify.get<{ Params: { id: string } }>('/orgs/:id/entitlements', async (request, reply) => {
    const orgId = requireUuid(request.params.id, 'organisation ID')
    const resolved = await withTenant(orgId, () => OutboxService.resolveOrgEntitlements(orgId))
    if (!resolved) {
      return reply.status(404).send({
        success: false,
        error: { code: 'ORG_NOT_FOUND', message: 'Organisation not found.' },
      })
    }
    return reply.send({ success: true, data: resolved })
  })

  fastify.get<{ Querystring: { cursor?: string } }>('/orgs/storefront-directory', async (request) => {
    const cursor = request.query.cursor ? requireUuid(request.query.cursor, 'cursor') : null
    return { success: true, data: await readOrgDirectory(cursor) }
  })

  fastify.get<{ Params: { id: string } }>('/orgs/:id/storefront-status', async (request) => {
    const id = requireUuid(request.params.id, 'organisation ID')
    return { success: true, data: await getStorefrontStatus(id) }
  })

  fastify.get<{ Params: { id: string } }>('/orgs/:id/storefront-snapshot', async (request) => {
    const id = requireUuid(request.params.id, 'organisation ID')
    return { success: true, data: await getStorefrontSnapshot(id) }
  })

  fastify.post<{ Body: { kind: 'cookie' | 'bearer'; credential: string } }>('/sessions/resolve', {
    schema: {
      body: {
        type: 'object', required: ['kind', 'credential'],
        properties: {
          kind: { type: 'string', enum: ['cookie', 'bearer'] },
          credential: { type: 'string', minLength: 1, maxLength: 16384 },
        },
      },
    },
  }, async (request, reply) => {
    const { kind, credential } = request.body
    try {
      const invalid = new SessionProfileError(401, 'UNAUTHORIZED', 'Invalid or expired token')
      if (/[\x00-\x1f\x7f-\uffff]/.test(credential) || (kind === 'bearer' && /[\s,]/.test(credential))) throw invalid
      const headers = kind === 'bearer'
        ? new Headers({ authorization: `Bearer ${credential}` })
        : new Headers({ cookie: credential })
      const { response } = await auth.api.getSession({
        headers, returnHeaders: true, query: { disableRefresh: true, disableCookieCache: true },
      })
      if (!response?.session || !response.user) throw invalid
      const account = await findAuthAccount(response.user.id)
      if (!account) throw new SessionProfileError(403, 'PROFILE_ENDED', 'Profile access ended', 'ACCOUNT_MISSING')
      if (!account.isActive) throw new SessionProfileError(403, 'ACCOUNT_INACTIVE', 'Account inactive')
      const { activeProfile, expiresAt, changed } = await resolveSessionProfile(response.session, account.id)
      if (changed) reply.header('X-Profile-Changed', '1')
      return {
        success: true,
        data: { accountId: account.id, profileId: activeProfile.id, orgId: activeProfile.orgId,
          role: activeProfile.role, expiresAt: expiresAt.toISOString() },
      }
    } catch (error) {
      return sendProfileError(request, reply, error, true)
    }
  })

  /**
   * POST /internal/orgs/:orgId/jobs/from-enquiry
   */
  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/jobs/from-enquiry', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const parsed = createJobFromEnquiryBodySchema.safeParse(request.body)
    if (!parsed.success) {
      throw new AppError('Invalid from-enquiry body.', 422, 'VALIDATION', parsed.error.issues)
    }
    const result = await JobFromEnquiryService.create(org, parsed.data, {
      key: requireIdempotencyKey(request), requestId: requestIdOf(request), profileId: actorProfileId(request),
    })
    return reply.send({ success: true, data: createJobFromEnquiryResponseSchema.parse(result) })
  })

  /**
   * POST /internal/orgs/:orgId/sms
   * Never log destination or body.
   */
  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/sms', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const parsed = sendSmsBodySchema.safeParse(request.body)
    if (!parsed.success) {
      throw new AppError('Invalid SMS body.', 422, 'VALIDATION', parsed.error.issues)
    }
    const idempotencyKey = requireIdempotencyKey(request)
    const scope = `internal.sms:${org.orgId}:${parsed.data.purpose}:${idempotencyKey}`
    const requestHash = InternalIdempotency.hashRequest({
      purpose: parsed.data.purpose,
      bodyLen: parsed.data.body.length,
    })
    const existing = await InternalIdempotency.begin({
      orgId: org.orgId,
      scope,
      key: idempotencyKey,
      requestHash,
    })
    if (existing.hit) {
      const replay = sendSmsResponseSchema.parse(existing.response)
      return reply.send({ success: true, data: replay })
    }

    try {
      const result = await sendTransactionalSms({
        orgId: org.orgId,
        to: parsed.data.to,
        body: parsed.data.body,
        purpose: parsed.data.purpose,
        timezone: org.timezone,
      })
      const data = sendSmsResponseSchema.parse(result)
      await InternalIdempotency.complete(scope, idempotencyKey, data)
      await InternalAuditService.write({
        orgId: org.orgId,
        action: 'sms.sent',
        entity: 'sms',
        requestId: requestIdOf(request),
        profileId: actorProfileId(request),
        changes: { purpose: parsed.data.purpose, messageId: data.messageId },
      })
      request.log.info({
        requestId: requestIdOf(request),
        purpose: parsed.data.purpose,
        messageId: data.messageId,
      }, 'internal.sms.sent')
      return reply.send({ success: true, data })
    } catch (err) {
      await InternalIdempotency.fail(scope, idempotencyKey)
      throw err
    }
  })

  /**
   * POST /internal/orgs/:orgId/payments/start
   */
  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/payments/start', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const parsed = startPaymentBodySchema.safeParse(request.body)
    if (!parsed.success) {
      throw new AppError('Invalid payment start body.', 422, 'VALIDATION', parsed.error.issues)
    }
    const idempotencyKey = requireIdempotencyKey(request)
    const scope = `internal.payments.start:${org.orgId}:${parsed.data.purpose}:${idempotencyKey}`
    const requestHash = InternalIdempotency.hashRequest(parsed.data)
    const existing = await InternalIdempotency.begin({
      orgId: org.orgId,
      scope,
      key: idempotencyKey,
      requestHash,
    })
    if (existing.hit) {
      const replay = startPaymentResponseSchema.parse(existing.response)
      return reply.send({ success: true, data: replay })
    }

    try {
      const result = await InternalPaymentService.start(org, parsed.data, requestIdOf(request))
      const data = startPaymentResponseSchema.parse(result)
      await InternalIdempotency.complete(scope, idempotencyKey, data)
      await InternalAuditService.write({
        orgId: org.orgId,
        action: 'payment.start',
        entity: 'payment',
        requestId: requestIdOf(request),
        profileId: actorProfileId(request),
        changes: { purpose: parsed.data.purpose },
      })
      return reply.send({ success: true, data })
    } catch (err) {
      await InternalIdempotency.fail(scope, idempotencyKey)
      throw err
    }
  })

  // —— Facade reads (ADR-0036 phase 2) ——

  /**
   * GET /internal/accounts/:accountId/panel-context
   * Profiles the account may switch to (same eligibility as /auth/me). Never exposes phone/email.
   */
  fastify.get<{ Params: { accountId: string }; Querystring: { profileId?: string } }>(
    '/accounts/:accountId/panel-context',
    async (request, reply) => {
      const accountId = requireUuid(request.params.accountId, 'account id')
      const profileId = request.query.profileId ? requireUuid(request.query.profileId, 'profile id') : undefined
      const data = panelContextResponseSchema.parse(await InternalFacadeService.panelContext(accountId, profileId))
      return reply.send({ success: true, data })
    },
  )

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/customers', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const query = parseOrThrow(listCustomersQuerySchema, request.query, 'query')
    const data = cursorPageSchema(customerSummarySchema).parse(await InternalFacadeService.listCustomers(org, query))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/customers/:id', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const id = requireUuid(request.params.id, 'customer id')
    const data = customerDetailSchema.parse(await InternalFacadeService.getCustomer(org, id))
    return reply.send({ success: true, data })
  })

  /** A customer's jobs and invoices, newest first (ADR-0042 B1). Inside the existing customers group. */
  fastify.get<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/customers/:id/jobs', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const id = requireUuid(request.params.id, 'customer id')
    const query = parseOrThrow(cursorQuerySchema, request.query, 'query')
    const data = cursorPageSchema(customerJobSchema).parse(await InternalFacadeService.listCustomerJobs(org, id, query))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/payments/summary', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const data = paymentsSummarySchema.parse(await InternalFacadeService.paymentsSummary(org))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/payments/invoices', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const query = parseOrThrow(listInvoicesQuerySchema, request.query, 'query')
    const data = cursorPageSchema(invoiceListItemSchema).parse(await InternalFacadeService.listInvoices(org, query))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/reports', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const query = parseOrThrow(reportsQuerySchema, request.query, 'query')
    const data = reportsSummarySchema.parse(await InternalFacadeService.reports(org, query))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/overview', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const data = overviewSchema.parse(await InternalFacadeService.overview(org))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/schedule', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const query = parseOrThrow(scheduleQuerySchema, request.query, 'query')
    const data = scheduleResponseSchema.parse(await InternalFacadeService.schedule(org, query))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/quotes/summary', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const data = quotesSummarySchema.parse(await InternalFacadeService.quotesSummary(org))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/quotes', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const query = parseOrThrow(listQuotesQuerySchema, request.query, 'query')
    const data = cursorPageSchema(quoteListItemSchema).parse(await InternalFacadeService.listQuotes(org, query))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/reviews/summary', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const data = reviewsSummarySchema.parse(await InternalFacadeService.reviewsSummary(org))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/reviews', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const query = parseOrThrow(listReviewsQuerySchema, request.query, 'query')
    const data = cursorPageSchema(reviewListItemSchema).parse(await InternalFacadeService.listReviews(org, query))
    return reply.send({ success: true, data })
  })

  // —— Facade writes (ADR-0036 phase 3b): Idempotency-Key + audit_log ——

  fastify.put<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/customers/:id/notes', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const id = requireUuid(request.params.id, 'customer id')
    const body = parseOrThrow(updateCustomerNotesBodySchema, request.body, 'notes body')
    const data = await idempotentWrite(request, org, {
      name: 'customers.notes',
      entityId: id,
      hashPayload: { id, notes: body.notes },
      schema: okResponseSchema,
      run: () => InternalFacadeService.updateCustomerNotes(org, id, body.notes),
      audit: { action: 'customer.notes_updated', entity: 'customer', changes: () => ({ notesLength: body.notes.length }) },
    })
    return reply.send({ success: true, data })
  })

  fastify.put<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/jobs/:id/assignment', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const id = requireUuid(request.params.id, 'job id')
    const body = parseOrThrow(assignJobBodySchema, request.body, 'assignment body')
    const data = await idempotentWrite(request, org, {
      name: 'jobs.assignment',
      entityId: id,
      hashPayload: { id, ...body },
      schema: okResponseSchema,
      run: () => InternalFacadeService.assignJob(org, id, body),
      audit: { action: 'job.assigned', entity: 'job', changes: () => ({ profileId: body.profileId, day: body.day }) },
    })
    return reply.send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/quotes/nudge', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const data = await idempotentWrite(request, org, {
      name: 'quotes.nudge',
      hashPayload: { orgId: org.orgId },
      schema: nudgeQuotesResponseSchema,
      run: () => InternalFacadeService.nudgeQuotes(org, requestIdOf(request), actorProfileId(request)),
      // Per-quote `quote.nudged` rows are written by the service; this is the batch summary.
      audit: { action: 'quote.nudge_batch', entity: 'quote', changes: (d) => ({ nudged: d.nudged }) },
    })
    return reply.send({ success: true, data })
  })

  fastify.put<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/reviews/:id/reply', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const id = requireUuid(request.params.id, 'review id')
    const body = parseOrThrow(replyToReviewBodySchema, request.body, 'reply body')
    const data = await idempotentWrite(request, org, {
      name: 'reviews.reply',
      entityId: id,
      hashPayload: { id, replyLength: body.reply.length },
      schema: okResponseSchema,
      run: () => InternalFacadeService.replyToReview(org, id, body.reply),
      audit: { action: 'review.replied', entity: 'review', changes: () => ({ replyLength: body.reply.length }) },
    })
    return reply.send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/payments/invoices/:id/remind', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const id = requireUuid(request.params.id, 'invoice id')
    const data = await idempotentWrite(request, org, {
      name: 'payments.invoices.remind',
      entityId: id,
      hashPayload: { id },
      schema: remindInvoiceResponseSchema,
      run: async () => {
        const { messageId } = await InternalFacadeService.remindInvoice(org, id)
        return { messageId }
      },
      audit: { action: 'invoice.reminded', entity: 'invoice', changes: (d) => ({ messageId: d.messageId }) },
    })
    return reply.send({ success: true, data })
  })
}
