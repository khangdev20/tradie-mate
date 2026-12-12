import { and, eq, sql } from 'drizzle-orm'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import type { CreateJobFromEnquiryBody } from '@tradiemate/contracts'
import { db } from '../config/db'
import { customers } from '../db/schema/customers'
import { jobs } from '../db/schema/jobs'
import { idempotencyKeys } from '../db/schema/audit'
import { InternalAuditService } from './internal-audit.service'
import type { ResolvedOrg } from './internal-org.service'
import { MapboxService } from './mapbox.service'
import { AppError } from '../utils/errors'

export class JobFromEnquiryService {
  static async create(org: ResolvedOrg, input: CreateJobFromEnquiryBody, audit?: {
    key: string
    requestId: string
    profileId?: string | null
  }) {
    const { orgId, ownerId } = org
    const scope = `internal.jobs.from-enquiry:${orgId}`
    const keyWhere = audit && and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, audit.key))
    const sourceWhere = and(eq(jobs.orgId, orgId), eq(jobs.enquiryId, input.enquiryId))
    const address = input.suburb?.trim() || 'Address TBC'
    const phone = input.customerPhone.replace(/\s/g, '')

    return withTenant(orgId, async () => {
      const [known] = await db.select({ id: jobs.id }).from(jobs).where(sourceWhere).limit(1)
      const point = known || !input.suburb ? null : await MapboxService.geocodeAddress(address).catch(() => null)

      return db.transaction(async (tx) => {
        if (audit) {
          const [claim] = await tx.insert(idempotencyKeys).values({
            orgId, scope, key: audit.key, requestHash: input.enquiryId,
            expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
          }).onConflictDoNothing({ target: [idempotencyKeys.scope, idempotencyKeys.key] }).returning({ id: idempotencyKeys.id })
          if (!claim) {
            const [previous] = await tx.select({ hash: idempotencyKeys.requestHash }).from(idempotencyKeys).where(keyWhere)
            if (previous?.hash !== input.enquiryId) {
              throw new AppError('This key belongs to a different enquiry.', 409, 'IDEMPOTENCY_CONFLICT')
            }
          }
        }

        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`website-enquiry:${orgId}:${input.enquiryId}`}, 0))`)
        const [existing] = await tx.select({ id: jobs.id, customerId: jobs.customerId }).from(jobs).where(sourceWhere).limit(1)
        if (existing?.customerId) {
          const result = { jobId: existing.id, customerId: existing.customerId }
          if (keyWhere) await tx.update(idempotencyKeys).set({ response: result, status: 'completed' }).where(keyWhere)
          return result
        }

        let [customer] = await tx.select({ id: customers.id }).from(customers)
          .where(and(eq(customers.orgId, orgId), eq(customers.phone, phone))).orderBy(customers.id).limit(1)
        if (!customer) {
          ;[customer] = await tx.insert(customers).values({
            orgId, tradieId: ownerId, name: input.customerName, phone, email: input.customerEmail,
            address, suburb: input.suburb, source: 'WEBSITE',
          }).returning({ id: customers.id })
        }
        const [job] = await tx.insert(jobs).values({
          orgId, tradieId: ownerId, customerId: customer.id, enquiryId: input.enquiryId,
          title: input.message.slice(0, 100) || `Website enquiry from ${input.customerName}`,
          description: input.message, address, suburb: input.suburb, photos: input.photoKeys,
          source: 'WEBSITE', urgency: 'FLEXIBLE', jobType: 'Website', status: 'UPCOMING',
          scheduledAt: new Date(), estimatedDurationMin: 60,
          lat: point ? String(point.latitude) : null, lng: point ? String(point.longitude) : null,
        }).returning({ id: jobs.id })
        await tx.update(customers).set({
          totalJobs: sql`${customers.totalJobs} + 1`, lastJobAt: new Date(), updatedAt: new Date(),
        }).where(and(eq(customers.id, customer.id), eq(customers.orgId, orgId)))

        const result = { jobId: job.id, customerId: customer.id }
        if (audit && keyWhere) {
          await InternalAuditService.write({
            orgId, requestId: audit.requestId, profileId: audit.profileId, action: 'job.from_enquiry',
            entity: 'job', entityId: job.id, changes: { customerId: customer.id, enquiryId: input.enquiryId, sourceChannel: input.sourceChannel },
          }, tx)
          await tx.update(idempotencyKeys).set({ response: result, status: 'completed' }).where(keyWhere)
        }
        return result
      })
    })
  }
}
