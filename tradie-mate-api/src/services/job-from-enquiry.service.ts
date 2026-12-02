import { and, eq } from 'drizzle-orm'
import type { CreateJobFromEnquiryBody } from '@tradiemate/contracts'
import { db } from '../config/db'
import { customers } from '../db/schema/customers'
import { jobs } from '../db/schema/jobs'
import { JobService } from './job.service'
import type { ResolvedOrg } from './internal-org.service'

/**
 * Create (or match) a customer and an UPCOMING job from an accepted website enquiry.
 * Idempotent per enquiry id via the caller's Idempotency-Key scope.
 */
export class JobFromEnquiryService {
  static async create(org: ResolvedOrg, input: CreateJobFromEnquiryBody) {
    const normalizedPhone = input.customerPhone.replace(/\s/g, '')
    const address = input.suburb?.trim() || 'Address TBC'

    const [existingByOrg] = await db
      .select()
      .from(customers)
      .where(and(eq(customers.orgId, org.orgId), eq(customers.phone, normalizedPhone)))
      .limit(1)

    let customer = existingByOrg
    if (!customer) {
      const [existingByOwner] = await db
        .select()
        .from(customers)
        .where(and(eq(customers.tradieId, org.ownerId), eq(customers.phone, normalizedPhone)))
        .limit(1)
      customer = existingByOwner
    }

    if (!customer) {
      const [created] = await db
        .insert(customers)
        .values({
          tradieId: org.ownerId,
          orgId: org.orgId,
          name: input.customerName,
          phone: normalizedPhone,
          email: input.customerEmail ?? null,
          suburb: input.suburb ?? null,
          address,
          source: 'WEBSITE',
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning()
      customer = created
    } else if (!customer.orgId) {
      await db
        .update(customers)
        .set({ orgId: org.orgId, updatedAt: new Date() })
        .where(eq(customers.id, customer.id))
    }

    const title = input.message.slice(0, 100) || `Website enquiry from ${input.customerName}`
    const created = await JobService.createJob(org.ownerId, {
      title,
      customerId: customer.id,
      customerName: input.customerName,
      customerPhone: normalizedPhone,
      description: input.message,
      address,
      source: 'WEBSITE',
      urgency: 'FLEXIBLE',
      notes: `enquiryId:${input.enquiryId}`,
      jobType: 'Website',
    })

    if (created.orgId !== org.orgId) {
      await db
        .update(jobs)
        .set({ orgId: org.orgId, suburb: input.suburb ?? created.suburb, updatedAt: new Date() })
        .where(eq(jobs.id, created.id))
    }

    if (input.photoKeys?.length) {
      await db
        .update(jobs)
        .set({ photos: input.photoKeys, updatedAt: new Date() })
        .where(eq(jobs.id, created.id))
    }

    return { jobId: created.id as string, customerId: customer.id }
  }
}
