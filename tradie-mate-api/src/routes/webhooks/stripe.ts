import type { FastifyRequest, FastifyReply } from 'fastify'
import type Stripe from 'stripe'
import { env } from '../../config/env'
import { stripe } from '../../config/stripe'
import { WebhookInboxService } from '../../services/webhook-inbox.service'
import { processStripeWebhook } from '../../services/stripe-webhook.service'

export async function stripeWebhookHandler(request: FastifyRequest, reply: FastifyReply) {
  const signature = request.headers['stripe-signature']
  if (typeof signature !== 'string') return reply.code(400).send({ error: 'Invalid Stripe webhook signature.' })
  const raw = request.rawBody
  const secrets = [env.STRIPE_WEBHOOK_SECRET, env.STRIPE_CONNECT_WEBHOOK_SECRET, env.STRIPE_BILLING_WEBHOOK_SECRET]

  let event: Stripe.Event | undefined
  if (raw) {
    for (const secret of secrets) {
      if (!secret) continue
      try {
        event = stripe.webhooks.constructEvent(raw, signature, secret)
        break
      } catch {
        // Each configured Stripe endpoint has its own signing secret.
      }
    }
  }
  if (!event) return reply.code(400).send({ error: 'Invalid Stripe webhook signature.' })

  let id: string
  try {
    id = await WebhookInboxService.ingest({ provider: 'stripe', eventId: event.id, signature, payload: event })
  } catch {
    request.log.error({ eventId: event.id }, 'Stripe webhook could not be persisted')
    return reply.code(503).send({ error: 'Stripe webhook inbox unavailable.' })
  }
  // The replay worker can pick up any pending delivery if this process exits.
  void processStripeWebhook(id).then((status) => {
    if (status === 'failed') request.log.warn({ eventId: event.id }, 'Stripe webhook processing failed')
  }).catch((error) => request.log.error({ err: error, eventId: event.id }, 'Stripe webhook retry state could not be saved'))
  return reply.code(200).send({ success: true, data: { received: true } })
}
