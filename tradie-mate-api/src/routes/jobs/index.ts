import { FastifyInstance, FastifyRequest } from 'fastify'
import { requireAuth, requireOnboarded } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { jobs } from '../../db/schema/jobs'
import { customers } from '../../db/schema/customers'
import { trackingSessions } from '../../db/schema/location'
import { eq, and, asc, count, desc, lt, or, sql } from 'drizzle-orm'
import { JobService, JobStatus, CreateJobInput } from '../../services/job.service'
import { EntitlementService } from '../../services/entitlement.service'
import { AppError } from '../../utils/errors'
import { requireTenant } from '../../utils/tenant'
import { firestore } from '../../config/firebase'
import { env } from '../../config/env'
import twilio from 'twilio'
import crypto from 'crypto'
import { listCursorQuerySchema, jobCreateBodySchema, jobTransitionBodySchema } from '@tradiemate/contracts'
import { decodeCreatedCursor, nextCreatedCursor } from '../../utils/cursor'
import { trackingUrlFor } from '../../utils/tracking-link'

const twilioClient = twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN)

export async function jobRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireAuth)
  fastify.addHook('preHandler', requireOnboarded)

  // 1. List jobs — cursor pagination (ADR-0044); legacy offset still accepted.
  fastify.get<{ Querystring: { status?: string; limit?: number; offset?: number; cursor?: string } }>('/', async (request) => {
    const cursorQuery = listCursorQuerySchema.safeParse(request.query)
    if (!cursorQuery.success) {
      throw new AppError('Invalid pagination.', 422, 'VALIDATION_ERROR', cursorQuery.error.issues)
    }
    const { status, offset = 0 } = request.query as { status?: string; offset?: number }
    const { orgId } = requireTenant(request)
    const limit = cursorQuery.data.limit
    const cursor = decodeCreatedCursor(cursorQuery.data.cursor)

    const conditions = [eq(jobs.orgId, orgId)]
    if (status) {
      const normalizedStatus = JobService.normalizeStatus(status)
      conditions.push(eq(jobs.status, normalizedStatus as any))
    }
    if (cursor) {
      const createdAt = new Date(cursor.createdAt)
      conditions.push(or(
        lt(jobs.createdAt, createdAt),
        and(eq(jobs.createdAt, createdAt), lt(jobs.id, cursor.id)),
      )!)
    }

    const whereClause = and(...conditions)
    const [totalResult] = await db
      .select({ total: count() })
      .from(jobs)
      .where(and(eq(jobs.orgId, orgId), status ? eq(jobs.status, JobService.normalizeStatus(status) as any) : sql`true`))

    const jobRows = await db
      .select({ job: jobs, customer: customers })
      .from(jobs)
      .leftJoin(customers, and(eq(jobs.customerId, customers.id), eq(customers.orgId, orgId)))
      .where(whereClause)
      .orderBy(desc(jobs.createdAt), desc(jobs.id))
      .limit(limit)
      .offset(cursor ? 0 : offset)

    const jobList = jobRows.map((row) => JobService.formatJobResponse(row.job, row.customer))
    const nextCursor = nextCreatedCursor(jobList.map((j) => ({
      id: j.id,
      createdAt: j.createdAt,
    })), limit)

    return {
      success: true,
      data: {
        jobs: jobList,
        meta: {
          total: Number(totalResult?.total ?? 0),
          limit,
          offset: cursor ? undefined : offset,
          nextCursor,
        },
      },
    }
  })

  // 2. Get job by ID
  fastify.get<{ Params: { id: string } }>('/:id', async (request) => {
    const job = await JobService.getJobInOrg(request.params.id, requireTenant(request).orgId)
    return {
      success: true,
      data: job,
    }
  })

  // 3. Create job
  fastify.post<{ Body: CreateJobInput }>('/', async (request, reply) => {
    const tradieId = request.tradie.id
    const parsed = jobCreateBodySchema.safeParse(request.body)
    if (!parsed.success) {
      throw new AppError('Job title and address are required.', 422, 'VALIDATION_ERROR', parsed.error.issues)
    }
    const body = parsed.data

    await EntitlementService.requireUsageLimit(tradieId, 'jobsCreated', 'maxJobsPerMonth')

    const newJob = await JobService.createJob(tradieId, {
      ...body,
      title: body.title.trim(),
      address: body.address.trim(),
    }, requireTenant(request).orgId)

    await EntitlementService.incrementUsage(tradieId, 'jobsCreated')

    return reply.status(201).send({
      success: true,
      data: newJob,
    })
  })

  // 4. Update job notes
  fastify.patch<{ Params: { id: string }; Body: { notes: string } }>('/:id', async (request) => {
    const { notes } = request.body
    if (notes === undefined) {
      throw new AppError('Notes field is required.', 400, 'VALIDATION_ERROR')
    }

    const updated = await JobService.updateNotes(request.params.id, requireTenant(request).orgId, notes)
    return {
      success: true,
      data: updated,
    }
  })

  // 5. Update status
  fastify.patch<{
    Params: { id: string }
    Body: { status: JobStatus; expectedVersion?: number }
  }>('/:id/status', async (request) => {
    const parsed = jobTransitionBodySchema.safeParse(request.body)
    if (!parsed.success) {
      throw new AppError('Status is required', 422, 'VALIDATION_ERROR', parsed.error.issues)
    }
    const { status, expectedVersion } = parsed.data

    if (status === 'COMMUTING') {
      await EntitlementService.requireEntitlement(request.tradie.id, 'customerTrackingEnabled')
    }

    const updatedJob = await JobService.transitionStatus(
      request.params.id,
      requireTenant(request).orgId,
      status,
      expectedVersion,
    )

    return {
      success: true,
      data: updatedJob,
    }
  })

  // 6. Start commute — creates tracking session + Firestore doc + Twilio SMS
  fastify.post<{ Params: { id: string } }>('/:id/start-commute', async (request, reply) => {
    const { id: jobId } = request.params
    const tradieId = request.tradie.id
    const tradie = request.tradie

    // Entitlement check (belt-and-suspenders alongside status transition guard)
    await EntitlementService.requireEntitlement(tradieId, 'customerTrackingEnabled')

    // Verify job ownership
    const job = await JobService.getJobInOrg(jobId, requireTenant(request).orgId)

    // Generate unique tracking token
    const trackingToken = crypto.randomUUID()
    const expiresAt = new Date(Date.now() + 4 * 60 * 60 * 1000) // 4 hours

    // One session row per tradie and per job (both columns are UNIQUE), so replace
    // whatever an earlier commute left behind instead of upserting on one column only.
    await db.transaction(async (tx) => {
      await tx
        .delete(trackingSessions)
        .where(or(eq(trackingSessions.tradieId, tradieId), eq(trackingSessions.jobId, jobId)))
      await tx.insert(trackingSessions).values({
        tradieId,
        jobId,
        isActive: true,
        startedAt: new Date(),
      })
    })

    // Update job with tracking token
    await db
      .update(jobs)
      .set({
        trackingToken,
        trackingTokenExpiresAt: expiresAt,
        commutingStartedAt: new Date(),
        status: 'COMMUTING',
        updatedAt: new Date(),
      })
      .where(and(eq(jobs.id, jobId), eq(jobs.orgId, requireTenant(request).orgId)))

    // Create initial Firestore tracking document
    const tradieName = `${tradie.firstName} ${tradie.lastName}`.trim()
    const plateParts = [tradie.vehicleColor, tradie.vehicleMake, tradie.vehiclePlate].filter(Boolean)
    const plateDisplay = plateParts.join(' · ') || 'TradieMate Vehicle'

    // Best-effort: the public track page falls back to tracking_sessions in Postgres.
    try {
      await firestore.collection('tracking').doc(jobId).set({
        jobId,
        tradieId,
        tradieFirstName: tradie.firstName,
        plateDisplay,
        latitude: null,
        longitude: null,
        heading: 0,
        speedMetersPerSecond: 0,
        etaSeconds: null,
        distanceRemainingMeters: null,
        routePolyline: null,
        status: 'COMMUTING',
        updatedAt: new Date().toISOString(),
        staleAfterSeconds: 20,
      })
    } catch (fsErr) {
      fastify.log.warn({ fsErr, jobId }, 'Failed to create Firestore tracking doc')
    }

    // Send Twilio SMS to customer with tracking link (best-effort)
    const trackingUrl = trackingUrlFor(trackingToken)
    let smsSent = false
    if (job.customerId) {
      try {
        const [customer] = await db
          .select({ phone: customers.phone })
          .from(customers)
          .where(and(eq(customers.id, job.customerId), eq(customers.orgId, requireTenant(request).orgId)))
          .limit(1)

        if (customer?.phone) {
          await twilioClient.messages.create({
            from: env.TWILIO_FROM_NUMBER,
            to: customer.phone,
            body: `${tradieName} is en route. Track arrival: ${trackingUrl}`,
          })
          await db
            .update(jobs)
            .set({ trackingLinkSentAt: new Date() })
            .where(and(eq(jobs.id, jobId), eq(jobs.orgId, requireTenant(request).orgId)))
          smsSent = true
        }
      } catch (smsErr) {
        fastify.log.warn({ smsErr, jobId }, 'Failed to send tracking SMS')
      }
    }

    return reply.status(201).send({
      success: true,
      data: {
        trackingToken,
        trackingUrl,
        expiresAt: expiresAt.toISOString(),
        smsSent,
      },
    })
  })

  // 7. End commute — closes tracking session + deletes Firestore doc
  fastify.post<{ Params: { id: string } }>('/:id/end-commute', async (request) => {
    const { id: jobId } = request.params
    await JobService.getJobInOrg(jobId, requireTenant(request).orgId)

    await db
      .update(trackingSessions)
      .set({ isActive: false, endedAt: new Date() })
      .where(eq(trackingSessions.jobId, jobId))

    try {
      await firestore.collection('tracking').doc(jobId).delete()
    } catch (fsErr) {
      fastify.log.warn({ fsErr, jobId }, 'Failed to delete Firestore tracking doc')
    }

    return {
      success: true,
      data: { message: 'Commute tracking completed.' },
    }
  })

  // 8. Reschedule job
  fastify.patch<{
    Params: { id: string }
    Body: { scheduledAt: string; estimatedDurationMin?: number }
  }>('/:id/reschedule', async (request) => {
    const { id: jobId } = request.params
    const { scheduledAt, estimatedDurationMin } = request.body
    if (!scheduledAt) {
      throw new AppError('scheduledAt is required.', 400, 'VALIDATION_ERROR')
    }

    const newDate = new Date(scheduledAt)
    if (isNaN(newDate.getTime())) {
      throw new AppError('Invalid scheduledAt date format.', 400, 'INVALID_DATE')
    }

    await JobService.getJobInOrg(jobId, requireTenant(request).orgId)

    const updateValues: Record<string, any> = {
      scheduledAt: newDate,
      updatedAt: new Date(),
    }
    if (estimatedDurationMin !== undefined) {
      updateValues.estimatedDurationMin = estimatedDurationMin
    }

    const [updated] = await db
      .update(jobs)
      .set(updateValues)
      .where(and(eq(jobs.id, jobId), eq(jobs.orgId, requireTenant(request).orgId)))
      .returning()

    return {
      success: true,
      data: {
        id: updated.id,
        scheduledAt: updated.scheduledAt,
        estimatedDurationMin: updated.estimatedDurationMin,
        updatedAt: updated.updatedAt,
      },
    }
  })

  // 9. Approve job completion
  fastify.post<{ Params: { id: string } }>('/:id/approve-completion', async (request) => {
    const { id: jobId } = request.params
    const job = await JobService.getJobInOrg(jobId, requireTenant(request).orgId)

    if (job.status !== 'COMPLETED') {
      throw new AppError('Job must be COMPLETED before approval.', 400, 'INVALID_JOB_STATE')
    }

    return {
      success: true,
      data: { message: 'Job completion approved.' },
    }
  })
  // 5. Update job notes
  fastify.patch<{
    Params: { id: string }
    Body: { notes: string }
  }>('/:id/notes', async (request) => {
    const { notes } = request.body
    // Verify ownership
    await JobService.getJobInOrg(request.params.id, requireTenant(request).orgId)

    const [updated] = await db
      .update(jobs)
      .set({ notes, updatedAt: new Date() })
      .where(and(eq(jobs.id, request.params.id), eq(jobs.orgId, requireTenant(request).orgId)))
      .returning()

    return {
      success: true,
      data: { id: updated.id, notes: updated.notes },
    }
  })

}
