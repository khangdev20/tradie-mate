import type { FastifyInstance } from 'fastify'
import { partnerLeadBodySchema } from '@tradiemate/contracts'
import { requirePartnerAuth, requirePartnerScope } from '../../middleware/partner-auth.middleware'
import { JobService } from '../../services/job.service'
import { AppError } from '../../utils/errors'
import { PartnerWebhookService } from '../../services/partner-webhook.service'
import { db } from '../../config/db'
import { organisations } from '../../db/schema/teams'
import { eq } from 'drizzle-orm'

function partnerError(error: AppError) {
  return {
    error: {
      code: error.code,
      message: error.message,
      ...(error.details !== undefined ? { details: error.details } : {}),
    },
  }
}

export async function partnerRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requirePartnerAuth)

  // Skip legacy success wrapper — partner uses { data, meta } / { error }.
  fastify.addHook('onSend', async (_request, reply, payload) => {
    reply.header('x-tradiemate-envelope', 'partner')
    return payload
  })

  fastify.setErrorHandler((error, _request, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send(partnerError(error))
    }
    const err = error as { statusCode?: number; message?: string }
    const status = err.statusCode ?? 500
    return reply.status(status).send({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: err.message || 'Internal Server Error',
      },
    })
  })

  fastify.post('/leads', {
    preHandler: [requirePartnerScope('leads:write')],
    config: {
      rateLimit: { max: 60, timeWindow: '1 minute' },
    },
  }, async (request, reply) => {
    const parsed = partnerLeadBodySchema.safeParse(request.body)
    if (!parsed.success) {
      throw new AppError('Invalid lead payload.', 422, 'VALIDATION_ERROR', parsed.error.issues)
    }
    const key = request.partnerKey!
    const [org] = await db.select({ ownerId: organisations.ownerId })
      .from(organisations).where(eq(organisations.id, key.orgId)).limit(1)
    if (!org) throw new AppError('Organisation not found.', 404, 'ORG_NOT_FOUND')

    const lead = parsed.data
    const job = await JobService.createJob(org.ownerId, {
      title: lead.message ? lead.message.slice(0, 120) : `Lead from ${lead.name}`,
      address: lead.address ?? 'Address pending',
      customerName: lead.name,
      customerPhone: lead.phone,
      description: lead.message,
      source: 'WEBSITE',
      notes: lead.email ? `Email: ${lead.email}` : undefined,
    }, key.orgId)

    await PartnerWebhookService.enqueue(db, {
      orgId: key.orgId,
      type: 'job.created',
      data: { jobId: job.id, source: 'partner.leads' },
      eventId: job.id,
    })

    return reply.status(201).send({
      data: {
        jobId: job.id,
        customerId: job.customerId ?? null,
      },
    })
  })

  fastify.get<{ Params: { id: string } }>('/jobs/:id', {
    preHandler: [requirePartnerScope('jobs:read')],
    config: {
      rateLimit: { max: 120, timeWindow: '1 minute' },
    },
  }, async (request) => {
    if (request.partnerKey!.keyType === 'publishable') {
      throw new AppError('Publishable keys cannot read jobs.', 403, 'SCOPE_DENIED')
    }
    const job = await JobService.getJobInOrg(request.params.id, request.partnerKey!.orgId)
    return { data: job }
  })
}
