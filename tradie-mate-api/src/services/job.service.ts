import { db } from '../config/db'
import { jobs } from '../db/schema/jobs'
import { customers } from '../db/schema/customers'
import { eq, and, sql } from 'drizzle-orm'
import { AppError } from '../utils/errors'
import { activeTrackingUrl } from '../utils/tracking-link'
import { MapboxService } from './mapbox.service'
import { PartnerWebhookService } from './partner-webhook.service'

export type JobStatus =
  | 'DRAFT'
  | 'UPCOMING'
  | 'COMMUTING'
  | 'ARRIVED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'INVOICED'
  | 'CANCELLED'

const VALID_TRANSITIONS: Record<JobStatus, JobStatus[]> = {
  DRAFT: ['UPCOMING', 'CANCELLED'],
  UPCOMING: ['COMMUTING', 'CANCELLED'],
  COMMUTING: ['ARRIVED', 'IN_PROGRESS', 'CANCELLED'],
  ARRIVED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: ['INVOICED', 'CANCELLED'],
  INVOICED: [],
  CANCELLED: [],
}

export interface CreateJobInput {
  title: string
  customerName?: string
  customerPhone?: string
  customerId?: string
  description?: string
  jobType?: string
  address: string
  scheduledAt?: string
  estimatedDurationMin?: number
  urgency?: 'EMERGENCY' | 'TODAY' | 'THIS_WEEK' | 'FLEXIBLE'
  source?: 'MANUAL' | 'PHONE_CALL' | 'CUSTOMER_BOOKING' | 'REFERRAL' | 'WEBSITE'
  notes?: string
}

export class JobService {
  /** Maps legacy/client status aliases to canonical API statuses. */
  static normalizeStatus(status: string): JobStatus {
    if (status === 'PENDING') return 'UPCOMING'
    return status as JobStatus
  }

  static validateTransition(currentStatus: JobStatus, targetStatus: JobStatus): boolean {
    if (currentStatus === targetStatus) return true
    const allowed = VALID_TRANSITIONS[currentStatus] || []
    return allowed.includes(targetStatus)
  }

  static formatJobResponse(
    job: typeof jobs.$inferSelect,
    customer?: typeof customers.$inferSelect | null
  ) {
    return {
      ...job,
      customerName: customer?.name ?? null,
      customerPhone: customer?.phone ?? null,
      trackingUrl: activeTrackingUrl(job),
    }
  }

  static async findOrCreateCustomer(
    orgId: string,
    tradieId: string,
    name: string,
    phone: string,
    address?: string
  ) {
    const normalizedPhone = phone.replace(/\s/g, '')

    const [existing] = await db
      .select()
      .from(customers)
      .where(and(eq(customers.orgId, orgId), eq(customers.phone, normalizedPhone)))
      .limit(1)

    if (existing) {
      if (address && !existing.address) {
        await db
          .update(customers)
          .set({ address, updatedAt: new Date() })
          .where(and(eq(customers.id, existing.id), eq(customers.orgId, orgId)))
      }
      return existing
    }

    const [created] = await db
      .insert(customers)
      .values({
        tradieId,
        orgId,
        name,
        phone: normalizedPhone,
        address: address ?? null,
        source: 'MANUAL',
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning()

    return created
  }

  static async createJob(tradieId: string, input: CreateJobInput, orgId: string) {
    let customerId = input.customerId ?? null
    let customerRecord: typeof customers.$inferSelect | null = null

    if (!customerId && input.customerName && input.customerPhone) {
      customerRecord = await this.findOrCreateCustomer(
        orgId,
        tradieId,
        input.customerName,
        input.customerPhone,
        input.address
      )
      customerId = customerRecord.id
    } else if (customerId) {
      const [customer] = await db
        .select()
        .from(customers)
        .where(and(eq(customers.id, customerId), eq(customers.orgId, orgId)))
        .limit(1)
      if (!customer) {
        throw new AppError(
          'Customer not found or does not belong to you.',
          400,
          'CUSTOMER_NOT_FOUND'
        )
      }
      customerRecord = customer ?? null
    }

    // No real match means no coordinates; never store a made-up point.
    let lat: string | null = null
    let lng: string | null = null
    try {
      const geocode = await MapboxService.geocodeAddress(input.address)
      if (geocode) {
        lat = geocode.latitude.toString()
        lng = geocode.longitude.toString()
      }
    } catch (err) {
      console.warn('Geocoding failed for job address:', err)
    }

    const [newJob] = await db
      .insert(jobs)
      .values({
        tradieId,
        orgId,
        customerId,
        title: input.title,
        description: input.description ?? null,
        jobType: input.jobType ?? 'Repair',
        status: 'UPCOMING',
        urgency: input.urgency ?? 'FLEXIBLE',
        source: input.source ?? 'MANUAL',
        scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : new Date(),
        estimatedDurationMin: input.estimatedDurationMin ?? 60,
        address: input.address,
        notes: input.notes ?? null,
        lat,
        lng,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning()

    if (customerId) {
      await db
        .update(customers)
        .set({
          totalJobs: sql`total_jobs + 1`,
          lastJobAt: new Date(),
          updatedAt: new Date(),
        })
        .where(and(eq(customers.id, customerId), eq(customers.orgId, orgId)))
    }

    await PartnerWebhookService.enqueue(db, {
      orgId,
      type: 'job.created',
      data: { jobId: newJob.id, status: newJob.status },
      eventId: newJob.id,
    }).catch(() => undefined)

    return this.formatJobResponse(newJob, customerRecord)
  }

  static async getJobInOrg(jobId: string, orgId: string) {
    const [row] = await db
      .select({ job: jobs, customer: customers })
      .from(jobs)
      .leftJoin(customers, and(eq(jobs.customerId, customers.id), eq(customers.orgId, orgId)))
      .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
      .limit(1)

    if (!row) {
      throw new AppError('Job not found or you do not have permission to view it.', 404, 'JOB_NOT_FOUND')
    }

    return this.formatJobResponse(row.job, row.customer)
  }

  static async updateNotes(jobId: string, orgId: string, notes: string) {
    await this.getJobInOrg(jobId, orgId)

    const [updated] = await db
      .update(jobs)
      .set({ notes, updatedAt: new Date() })
      .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
      .returning()

    return updated
  }

  static async transitionStatus(
    jobId: string,
    orgId: string,
    targetStatus: JobStatus,
    expectedVersion?: number,
  ) {
    const normalizedTarget = this.normalizeStatus(targetStatus)
    const job = await this.getJobInOrg(jobId, orgId)
    const currentStatus = this.normalizeStatus(job.status as string)
    const currentVersion = Number(job.version ?? 1)

    if (!this.validateTransition(currentStatus, normalizedTarget)) {
      throw new AppError(
        `Cannot transition status directly from ${currentStatus} to ${normalizedTarget}.`,
        400,
        'INVALID_JOB_TRANSITION',
      )
    }

    if (currentStatus === normalizedTarget) {
      // Idempotent retry of the same status is OK only when the caller's version still matches.
      if (expectedVersion !== undefined && expectedVersion !== currentVersion) {
        throw new AppError(
          'This job was updated by another request. Refresh and try again.',
          409,
          'JOB_VERSION_CONFLICT',
          { jobId, expectedStatus: currentStatus, expectedVersion },
        )
      }
      return job
    }

    const updateFields: Record<string, unknown> = {
      status: normalizedTarget,
      version: sql`${jobs.version} + 1`,
      updatedAt: new Date(),
    }

    if (normalizedTarget === 'COMMUTING') {
      updateFields.commutingStartedAt = new Date()
    } else if (normalizedTarget === 'ARRIVED') {
      updateFields.arrivedAt = new Date()
    } else if (normalizedTarget === 'IN_PROGRESS') {
      updateFields.startedAt = new Date()
    } else if (normalizedTarget === 'COMPLETED') {
      updateFields.completedAt = new Date()
    }

    const predicates = [
      eq(jobs.id, jobId),
      eq(jobs.orgId, orgId),
      eq(jobs.status, currentStatus as any),
      eq(jobs.version, expectedVersion ?? currentVersion),
    ]

    const [updatedJob] = await db
      .update(jobs)
      .set(updateFields)
      .where(and(...predicates))
      .returning()

    if (!updatedJob) {
      throw new AppError(
        'This job was updated by another request. Refresh and try again.',
        409,
        'JOB_VERSION_CONFLICT',
        { jobId, expectedStatus: currentStatus, expectedVersion: expectedVersion ?? currentVersion },
      )
    }

    if (normalizedTarget === 'COMPLETED') {
      await PartnerWebhookService.enqueue(db, {
        orgId,
        type: 'job.completed',
        data: { jobId: updatedJob.id, status: updatedJob.status, version: updatedJob.version },
        eventId: updatedJob.id,
      }).catch(() => undefined)
    }

    return updatedJob
  }
}
