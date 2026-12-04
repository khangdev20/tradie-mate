import { requestTenantScope } from '@tradiemate/contracts/tenant-db'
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
import { assetsRoutes } from './routes/assets'
import { domainsRoutes } from './routes/domains'
import { enquiriesRoutes } from './routes/enquiries'
import { trafficRoutes } from './routes/traffic'
import type { PublicLimit } from './lib/storefront-rate-limit'
import { publicRoutes, type ReadPublishedObject } from './routes/public'
import { docsRoutes } from './routes/docs'
import { facadeRoutes } from './routes/facade'
import { meRoutes } from './routes/me'
import type { AssetSigner } from './lib/asset-signer'
import { createStubAssetSigner } from './lib/asset-signer'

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
  assetSigner?: AssetSigner
  trustedProxies?: string[]
  platformSuffix?: string
  publicLimit?: PublicLimit
  readPublishedObject?: ReadPublishedObject
  logger?: boolean
}

export function buildApp(opts: BuildAppOptions): FastifyInstance {
  const app = Fastify({ logger: opts.logger ?? true, trustProxy: opts.trustedProxies?.length ? opts.trustedProxies : false })
  app.addHook('onRequest', (_request, _reply, done) => requestTenantScope(done))
  app.register(cors, {
    origin: opts.panelOrigin ? [opts.panelOrigin] : false,
    credentials: true,
    // DELETE needed for assets/domains (ADR-0035). PATCH reserved; not used by Native routes yet.
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Expected-Profile-Id', 'Authorization', 'Idempotency-Key', 'If-Match'],
  })
  app.addHook('onRequest', (request, reply, done) => {
    if (request.url.startsWith('/v1/')) reply.header('Cache-Control', 'no-store')
    done()
  })

  // Same error shape as core: { error, code, details? }.
  app.setErrorHandler((err: FastifyError, _request, reply) => {
    if (err instanceof ApiError) {
      if (err.code === 'RATE_LIMITED' && err.details && typeof err.details === 'object' && err.details !== null) {
        const retry = (err.details as { retryAfterSec?: number }).retryAfterSec
        if (retry) reply.header('Retry-After', String(retry))
      }
      return reply.code(err.statusCode).send(err.toBody())
    }
    if (err.validation) {
      return reply.code(422).send({ error: err.message, code: 'VALIDATION', details: err.validation })
    }
    app.log.error(err)
    return reply.code(500).send({
      error: 'Internal error',
      code: 'INTERNAL',
      details: process.env.NODE_ENV === 'production' ? undefined : (err as Error).message,
    })
  })

  if (opts.redis) {
    app.register(healthRoutes, { db: opts.db, redis: opts.redis })
  } else {
    // Health checks only PostgreSQL when Redis is unavailable (e.g. in tests).
    app.get('/health', async () => ({ status: 'ok' }))
  }

  app.register(docsRoutes)

  // /events/core has its own Fastify registration scope, so its raw-body parser
  // leaves the other JSON routes unaffected.
  if (opts.applyEventQueue && opts.webhookSecret) {
    app.register(eventsRoutes, { applyEvent: opts.applyEventQueue, webhookSecret: opts.webhookSecret })
  }

  app.register(sessionPlugin, { verifier: opts.verifier, panelOrigin: opts.panelOrigin })
  app.register(planPlugin, { db: opts.db, core: opts.core, queueApplyEvent: opts.queueApplyEvent })
  app.register(meRoutes, { core: opts.core })
  app.register(templatesRoutes, { db: opts.db, core: opts.core, panelOrigin: opts.panelOrigin })
  app.register(sitesRoutes, { db: opts.db, core: opts.core, queueBuildSite: opts.queueBuildSite })
  app.register(assetsRoutes, {
    db: opts.db,
    assetSigner: opts.assetSigner ?? createStubAssetSigner(),
  })
  app.register(domainsRoutes, { db: opts.db })
  app.register(enquiriesRoutes, { db: opts.db, core: opts.core })
  app.register(trafficRoutes, { db: opts.db })
  app.register(facadeRoutes, { db: opts.db, core: opts.core })
  app.register(publicRoutes, {
    db: opts.db, core: opts.core, platformSuffix: opts.platformSuffix ?? 'tradiemate.site',
    limit: opts.publicLimit, readPublishedObject: opts.readPublishedObject,
  })

  return app
}
