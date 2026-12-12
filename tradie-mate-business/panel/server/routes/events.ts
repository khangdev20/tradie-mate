import type { FastifyPluginAsync } from 'fastify'
import { parseCoreEvent, verifySignature } from '@tradiemate/contracts'
import type { ApplyEventQueue } from '../queues'

export type EventsRouteOptions = {
  applyEvent: Pick<ApplyEventQueue, 'add'>
  webhookSecret: string
}

/**
 * POST /events/core (ADR-0009 / spec): HMAC-signed webhook from the core worker.
 * - Verify the signature on the raw body before parsing. Invalid signatures get a 401 and no queue entry.
 * - Parse with coreEvent, enqueue apply-event, and return 200 as soon as it is queued
 *   without waiting for processing, so core's retry cycle stays short.
 * - The worker writes event_inbox and the cache. The API only verifies signatures and enqueues.
 */
export const eventsRoutes: FastifyPluginAsync<EventsRouteOptions> = async (app, opts) => {
  // Preserve the raw body for this route so HMAC verification uses the original bytes.
  app.addContentTypeParser(
    'application/json',
    { parseAs: 'string' },
    (_req, body, done) => done(null, body),
  )

  app.post('/events/core', async (request, reply) => {
    const raw = typeof request.body === 'string' ? request.body : ''
    const signature = request.headers['x-tradiemate-signature'] as string | undefined

    if (!verifySignature(raw, signature, opts.webhookSecret)) {
      return reply.code(401).send({ error: 'Bad signature', code: 'UNAUTHORIZED' })
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      return reply.code(422).send({ error: 'Malformed JSON', code: 'VALIDATION' })
    }

    let event
    try {
      event = parseCoreEvent(parsed)
    } catch (err) {
      return reply.code(422).send({ error: 'Unknown event shape', code: 'VALIDATION', details: err instanceof Error ? err.message : err })
    }

    await opts.applyEvent.add('core-event', { kind: 'core-event', raw: event }, {
      jobId: event.id,
      attempts: 6,
      backoff: { type: 'exponential', delay: 10_000 },
      removeOnComplete: { age: 86_400, count: 10_000 },
      removeOnFail: { age: 604_800, count: 10_000 },
    })
    return reply.code(200).send({ ok: true })
  })
}
