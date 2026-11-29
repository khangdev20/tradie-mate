import type { FastifyPluginAsync } from 'fastify'
import { parseCoreEvent, verifySignature } from '@tradiemate/contracts'
import type { ApplyEventQueue } from '../queues'

export type EventsRouteOptions = {
  applyEvent: ApplyEventQueue
  webhookSecret: string
}

/**
 * POST /events/core (ADR-0009 / spec): webhook ký HMAC từ core worker.
 * - Chữ ký kiểm trên RAW body TRƯỚC khi parse; chữ ký sai → 401, không enqueue.
 * - Parse bằng coreEvent; enqueue apply-event; trả 200 NGAY khi đã vào queue
 *   (không đợi applied), để retry của core ngắn.
 * - Worker ghi event_inbox + cache; API chỉ kiểm chữ ký và enqueue.
 */
export const eventsRoutes: FastifyPluginAsync<EventsRouteOptions> = async (app, opts) => {
  // Giữ raw body cho đúng route này để kiểm HMAC trên bytes gốc.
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

    // Type lạ vẫn được enqueue để worker lưu vào event_inbox và bỏ qua (spec).
    let event
    try {
      event = parseCoreEvent(parsed)
    } catch (err) {
      return reply.code(422).send({ error: 'Unknown event shape', code: 'VALIDATION', details: err instanceof Error ? err.message : err })
    }

    await opts.applyEvent.add('core-event', { kind: 'core-event', raw: event })
    return reply.code(200).send({ ok: true })
  })
}
