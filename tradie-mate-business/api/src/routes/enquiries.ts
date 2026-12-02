import { and, desc, eq, ilike, or, sql } from 'drizzle-orm'
import type { FastifyPluginAsync } from 'fastify'
import type { CoreApiClient } from '@tradiemate/contracts'
import {
  enquiriesListQuerySchema,
  enquiryCloseBodySchema,
  enquiryReplyBodySchema,
} from '@tradiemate/contracts'
import type { DB } from '@tradiemate/business-db'
import { enquiries, enquiryPhotos, idempotencyKeys } from '@tradiemate/business-db/schema'
import { createHash } from 'node:crypto'
import { conflict, mapCoreFailure, notFound, validation } from '../errors'
import { CoreHttpError } from '../clients/core-client'
import { writePanelAudit } from '../lib/audit'

export type EnquiriesRouteOptions = { db: DB; core: CoreApiClient }

const WRITE_ROLES = ['owner', 'manager'] as const

function redactContact<T extends { name: string | null; phone: string | null; email?: string | null; redactedAt?: Date | null }>(
  row: T,
): T {
  if (!row.redactedAt) return row
  return { ...row, name: null, phone: null, email: null }
}

export const enquiriesRoutes: FastifyPluginAsync<EnquiriesRouteOptions> = async (app, { db, core }) => {
  app.get('/v1/enquiries', async (request) => {
    const session = await app.requireSession(request)
    await app.requirePlan(session.orgId, 'website')
    const query = enquiriesListQuerySchema.safeParse(request.query)
    if (!query.success) throw validation('Invalid query', query.error.issues)

    const filters = [eq(enquiries.orgId, session.orgId)]
    if (query.data.status) filters.push(eq(enquiries.status, query.data.status))
    if (query.data.siteId) filters.push(eq(enquiries.siteId, query.data.siteId))
    if (query.data.q) {
      const like = `%${query.data.q}%`
      filters.push(or(ilike(enquiries.name, like), ilike(enquiries.message, like))!)
    }

    const rows = await db
      .select({
        id: enquiries.id,
        siteId: enquiries.siteId,
        kind: enquiries.kind,
        name: enquiries.name,
        phone: enquiries.phone,
        status: enquiries.status,
        source: enquiries.source,
        pagePath: enquiries.pagePath,
        preferredTime: enquiries.preferredTime,
        createdAt: enquiries.createdAt,
        repliedAt: enquiries.repliedAt,
        redactedAt: enquiries.redactedAt,
        photoCount: sql<number>`(select count(*)::int from enquiry_photos ep where ep.org_id = ${enquiries.orgId} and ep.enquiry_id = ${enquiries.id})`,
      })
      .from(enquiries)
      .where(and(...filters))
      .orderBy(desc(enquiries.createdAt))
      .limit(query.data.limit + 1)

    let items = rows.map((r) => {
      const redacted = redactContact(r)
      return {
        id: redacted.id,
        siteId: redacted.siteId,
        kind: redacted.kind,
        name: redacted.redactedAt ? null : redacted.name,
        phone: redacted.redactedAt ? null : redacted.phone,
        status: redacted.status,
        source: redacted.source,
        pagePath: redacted.pagePath,
        preferredTime: redacted.preferredTime?.toISOString() ?? null,
        photoCount: redacted.photoCount,
        createdAt: redacted.createdAt.toISOString(),
        repliedAt: redacted.repliedAt?.toISOString() ?? null,
      }
    })

    if (query.data.cursor) {
      const idx = items.findIndex((i) => i.id === query.data.cursor)
      items = idx >= 0 ? items.slice(idx + 1) : items
    }
    const page = items.slice(0, query.data.limit)
    const nextCursor = items.length > query.data.limit ? page[page.length - 1]?.id ?? null : null
    return { items: page, nextCursor }
  })

  app.get('/v1/enquiries/:id', async (request) => {
    const session = await app.requireSession(request)
    await app.requirePlan(session.orgId, 'website')
    const { id } = request.params as { id: string }

    const [row] = await db
      .select()
      .from(enquiries)
      .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id)))
      .limit(1)
    if (!row) throw notFound('Enquiry not found')

    const photos = await db
      .select({ id: enquiryPhotos.id, r2Key: enquiryPhotos.r2Key, bytes: enquiryPhotos.bytes })
      .from(enquiryPhotos)
      .where(and(eq(enquiryPhotos.orgId, session.orgId), eq(enquiryPhotos.enquiryId, id)))

    const redacted = !!row.redactedAt
    return {
      id: row.id,
      siteId: row.siteId,
      kind: row.kind,
      name: redacted ? null : row.name,
      phone: redacted ? null : row.phone,
      email: redacted ? null : row.email,
      message: row.message,
      status: row.status,
      source: row.source,
      pagePath: row.pagePath,
      preferredTime: row.preferredTime?.toISOString() ?? null,
      photoCount: photos.length,
      createdAt: row.createdAt.toISOString(),
      repliedAt: row.repliedAt?.toISOString() ?? null,
      customerId: row.customerId,
      jobId: row.jobId,
      closedReason: (row.closedReason as 'no_reply' | 'spam' | 'lost' | 'not_interested' | 'duplicate' | 'other' | null) ?? null,
      photos: photos.map((p) => ({ id: p.id, r2Key: p.r2Key, bytes: Number(p.bytes) })),
    }
  })

  app.post('/v1/enquiries/:id/reply', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    await app.requirePlan(session.orgId, 'website')
    const { id } = request.params as { id: string }
    const body = enquiryReplyBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Invalid reply', body.error.issues)

    const [row] = await db
      .select()
      .from(enquiries)
      .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id)))
      .limit(1)
    if (!row) throw notFound('Enquiry not found')
    if (row.redactedAt) throw conflict('Enquiry contact details were removed')

    const replyKeyRaw = request.headers['idempotency-key']
    const replyKey =
      typeof replyKeyRaw === 'string' && replyKeyRaw.trim()
        ? replyKeyRaw.trim()
        : createHash('sha256').update(`enquiry.reply:${id}:${body.data.text}`).digest('hex')

    try {
      await core.sendSms({
        orgId: session.orgId,
        to: row.phone,
        body: body.data.text,
        purpose: 'enquiry_reply',
        idempotencyKey: replyKey,
      })
    } catch (err) {
      throw mapCoreFailure(err instanceof CoreHttpError || err instanceof Error ? err : new Error('SMS failed'))
    }

    const repliedAt = new Date()
    await db
      .update(enquiries)
      .set({ status: 'replied', repliedAt })
      .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id)))

    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'enquiry.replied',
      entity: 'enquiry',
      entityId: id,
      requestId: request.id,
    })

    return { status: 'replied' as const, repliedAt: repliedAt.toISOString() }
  })

  app.post('/v1/enquiries/:id/accept', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    await app.requirePlan(session.orgId, 'website')
    const { id } = request.params as { id: string }

    const idempotencyKey = request.headers['idempotency-key']
    const key = typeof idempotencyKey === 'string' ? idempotencyKey.trim() : ''
    if (!key) throw validation('Idempotency-Key header is required')

    const scope = `enquiry.accept:${session.orgId}:${id}`
    const [existing] = await db
      .select()
      .from(idempotencyKeys)
      .where(and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key)))
      .limit(1)
    if (existing?.status === 'completed' && existing.response) return existing.response

    const [row] = await db
      .select()
      .from(enquiries)
      .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id)))
      .limit(1)
    if (!row) throw notFound('Enquiry not found')
    if (row.redactedAt) throw conflict('Enquiry contact details were removed')
    if (row.status === 'booked' && row.jobId && row.customerId) {
      return { status: 'booked' as const, customerId: row.customerId, jobId: row.jobId }
    }

    const requestHash = createHash('sha256').update(id).digest('hex')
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

    let result: { jobId: string; customerId: string }
    try {
      result = await core.createJobFromEnquiry({
        orgId: session.orgId,
        enquiryId: id,
        customerName: row.name,
        customerPhone: row.phone,
        customerEmail: row.email ?? undefined,
        message: row.message,
        idempotencyKey: key,
      })
    } catch (err) {
      throw mapCoreFailure(err instanceof CoreHttpError || err instanceof Error ? err : new Error('Could not create job'))
    }

    await db
      .update(enquiries)
      .set({ status: 'booked', customerId: result.customerId, jobId: result.jobId })
      .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id)))

    const response = { status: 'booked' as const, customerId: result.customerId, jobId: result.jobId }
    await db
      .update(idempotencyKeys)
      .set({ status: 'completed', response })
      .where(and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key)))

    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'enquiry.accepted',
      entity: 'enquiry',
      entityId: id,
      requestId: request.id,
    })

    return response
  })

  app.post('/v1/enquiries/:id/quote', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    await app.requirePlan(session.orgId, 'website')
    const { id } = request.params as { id: string }

    const [row] = await db
      .select({ id: enquiries.id })
      .from(enquiries)
      .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id)))
      .limit(1)
    if (!row) throw notFound('Enquiry not found')

    // Opening a real quote in core is deferred with the Quotes module; status change is Native.
    await db
      .update(enquiries)
      .set({ status: 'quoted' })
      .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id)))

    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'enquiry.quoted',
      entity: 'enquiry',
      entityId: id,
      requestId: request.id,
    })

    return { status: 'quoted' as const }
  })

  app.post('/v1/enquiries/:id/close', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    await app.requirePlan(session.orgId, 'website')
    const { id } = request.params as { id: string }
    const body = enquiryCloseBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Invalid close body', body.error.issues)

    const [row] = await db
      .select({ id: enquiries.id })
      .from(enquiries)
      .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id)))
      .limit(1)
    if (!row) throw notFound('Enquiry not found')

    const status = body.data.reason === 'spam' ? ('spam' as const) : ('closed' as const)
    await db
      .update(enquiries)
      .set({ status, closedReason: body.data.reason })
      .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id)))

    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'enquiry.closed',
      entity: 'enquiry',
      entityId: id,
      changes: { reason: body.data.reason },
      requestId: request.id,
    })

    return { status, closedReason: body.data.reason }
  })
}
