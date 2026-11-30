import Fastify, { type FastifyError, type FastifyInstance } from 'fastify'
import cors from '@fastify/cors'
import type { SessionVerifier } from '@tradiemate/auth'
import type { DB } from '@tradiemate/business-db'
import type { CoreApiClient } from '@tradiemate/contracts'
import type Redis from 'ioredis'
import { ApiError } from './errors'
import type { ApplyEventQueue } from './queues'
import { sessionPlugin } from './plugins/session'
import { planPlugin, type QueueApplyEvent } from './plugins/plan'
import { eventsRoutes } from './routes/events'
import { healthRoutes } from './routes/health'
import { templatesRoutes } from './routes/templates'
import { sitesRoutes, type QueueBuildSite } from './routes/sites'

export type BusinessApiError = {
  error: string
  code: string
  details?: unknown
}

export type BuildAppOptions = {
  db: DB
  core: CoreApiClient
  verifier: SessionVerifier
  panelOrigin?: string
  redis?: Redis
  queueApplyEvent?: QueueApplyEvent
  queueBuildSite?: QueueBuildSite
  /** Queue and secret for enabling POST /events/core (core webhook). */
  applyEventQueue?: ApplyEventQueue
  webhookSecret?: string
  logger?: boolean
}

export function buildApp(opts: BuildAppOptions): FastifyInstance {
  const app = Fastify({ logger: opts.logger ?? true })
  app.register(cors, {
    origin: opts.panelOrigin ? [opts.panelOrigin] : false,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Expected-Profile-Id', 'Authorization'],
  })
  app.addHook('onRequest', (request, reply, done) => {
    if (request.url.startsWith('/v1/')) reply.header('Cache-Control', 'no-store')
    done()
  })

  // Same error shape as core: { error, code, details? }.
  app.setErrorHandler((err: FastifyError, _request, reply) => {
    if (err instanceof ApiError) {
      return reply.code(err.statusCode).send(err.toBody())
    }
    if (err.validation) {
      return reply.code(422).send({ error: err.message, code: 'VALIDATION', details: err.validation })
    }
    app.log.error(err)
    return reply.code(500).send({ error: 'Internal error', code: 'INTERNAL' })
  })

  if (opts.redis) {
    app.register(healthRoutes, { db: opts.db, redis: opts.redis })
  } else {
    // Health checks only PostgreSQL when Redis is unavailable (e.g. in tests).
    app.get('/health', async () => ({ status: 'ok' }))
  }

  // /events/core has its own Fastify registration scope, so its raw-body parser
  // leaves the other JSON routes unaffected.
  if (opts.applyEventQueue && opts.webhookSecret) {
    app.register(eventsRoutes, { applyEvent: opts.applyEventQueue, webhookSecret: opts.webhookSecret })
  }

  app.register(sessionPlugin, { verifier: opts.verifier, panelOrigin: opts.panelOrigin })
  app.get('/v1/me', (request) => app.requireSession(request, true))
  app.register(planPlugin, { db: opts.db, core: opts.core, queueApplyEvent: opts.queueApplyEvent })
  app.register(templatesRoutes, { db: opts.db })
  app.register(sitesRoutes, { db: opts.db, queueBuildSite: opts.queueBuildSite })

  return app
}
