import type { FastifyInstance } from 'fastify'
import type { SessionVerifier } from '@tradiemate/auth'
import type { DB } from '@tradiemate/business-db'
import type { CoreApiClient } from '@tradiemate/contracts'
import type { ApplyEventQueue } from './queues'
import { sessionPlugin } from './plugins/session'
import { planPlugin, type QueueApplyEvent } from './plugins/plan'
import { eventsRoutes } from './routes/events'
import { healthRoutes, type HealthRouteOptions } from './routes/health'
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

export type BuildAppOptions = {
  db: DB
  core: CoreApiClient
  verifier: SessionVerifier
  panelOrigin?: string
  redis?: HealthRouteOptions['redis']
  queueApplyEvent?: QueueApplyEvent
  queueBuildSite?: QueueBuildSite
  /** Queue and secret for enabling POST /events/core (core webhook). */
  applyEventQueue?: Pick<ApplyEventQueue, 'add'>
  webhookSecret?: string
  assetSigner?: AssetSigner
  trustedProxies?: string[]
  platformSuffix?: string
  publicLimit?: PublicLimit
  publicClientIp?: () => string | undefined
  readPublishedObject?: ReadPublishedObject
  logger?: boolean
  surface?: 'panel' | 'storefront'
}

export function registerBusinessRoutes(app: Pick<FastifyInstance, 'register' | 'get'>, opts: BuildAppOptions) {
  if (opts.surface !== 'storefront') {
    if (opts.redis) {
      app.register(healthRoutes, { db: opts.db, redis: opts.redis })
    } else {
      app.get('/health', async () => ({ status: 'ok' }))
    }

    app.register(docsRoutes)

    // The webhook's raw-body parser leaves the other JSON routes unaffected.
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
  }

  if (opts.surface !== 'panel') {
    app.register(publicRoutes, {
      db: opts.db, core: opts.core, platformSuffix: opts.platformSuffix ?? 'tradiemate.site',
      limit: opts.publicLimit, clientIp: opts.publicClientIp, readPublishedObject: opts.readPublishedObject,
    })
  }
}
