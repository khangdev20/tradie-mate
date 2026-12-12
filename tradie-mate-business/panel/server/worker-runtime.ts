import type { ExecutionContext, R2Bucket } from '@cloudflare/workers-types'
import { AsyncLocalStorage } from 'node:async_hooks'
import { isIP } from 'node:net'
import Redis from 'ioredis'
import { assertBusinessRole, createBusinessDatabase, type DB } from '@tradiemate/business-db'
import type { BuildAppOptions } from './business-routes'
import { createCoreClient } from './clients/core-client'
import { createSessionVerifier } from './clients/session-verifier'
import { businessEnvSchema } from './config/schema'
import { createFetchApp } from './fetch-app'
import { createStorefrontLimit } from './lib/storefront-rate-limit'
import { createWorkerAssetSigner } from './lib/worker-asset-signer'
import { createQueues } from './queues'

export type BusinessWorkerEnv = Record<string, unknown> & {
  PUBLISHED_SITES?: R2Bucket
  ASSETS?: { fetch(request: Request): Promise<Response> }
}

type RequestResources = {
  database: DB
  redis?: Redis
  queues?: ReturnType<typeof createQueues>
  clientIp?: string
}

export async function createWorkerRuntime(bindings: BusinessWorkerEnv) {
  const local = bindings.BUSINESS_LOCAL_PREVIEW === '1'
  const parsed = businessEnvSchema(local).safeParse(bindings)
  const publishedSites = bindings.PUBLISHED_SITES
  if (!parsed.success) {
    const names = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ')
    throw new Error(`Invalid Business Worker variables: ${names}`)
  }
  if (!publishedSites || typeof publishedSites.get !== 'function') {
    throw new Error('Missing PUBLISHED_SITES R2 binding')
  }
  const assets = bindings.ASSETS
  if (!assets || typeof assets.fetch !== 'function') throw new Error('Missing ASSETS binding')
  const env = parsed.data
  const panelOrigin = new URL(env.PANEL_URL)
  const scope = new AsyncLocalStorage<RequestResources>()

  function resources() {
    const current = scope.getStore()
    if (!current) throw new Error('Business Worker request scope is missing')
    return current
  }

  function redis() {
    return (resources().redis ??= new Redis(env.BUSINESS_REDIS_URL, {
      maxRetriesPerRequest: 0, retryStrategy: () => null, connectTimeout: 1_500, commandTimeout: 1_500,
    }))
  }

  function queues() {
    return (resources().queues ??= createQueues(redis()))
  }

  // Route registration is reusable, while each invocation owns its database and Redis I/O.
  const requestDb = new Proxy({} as DB, {
    get(_target, key: keyof DB) {
      const db = resources().database
      const value = db[key]
      return typeof value === 'function' ? value.bind(db) : value
    },
  })
  const options: BuildAppOptions = {
    db: requestDb,
    platformSuffix: env.BUSINESS_PLATFORM_SUFFIX,
    publicClientIp: () => resources().clientIp,
    publicLimit: createStorefrontLimit({ eval: (...args) => redis().eval(...args) }, env.STOREFRONT_RATE_SECRET),
    async readPublishedObject(key) {
      const object = await publishedSites.get(key)
      if (!object) return null
      return {
        body: object.body as unknown as ReadableStream<Uint8Array>,
        contentType: object.httpMetadata?.contentType ?? 'application/octet-stream',
      }
    },
    core: createCoreClient(env.CORE_API_URL, env.INTERNAL_SERVICE_TOKEN),
    verifier: createSessionVerifier(env.CORE_API_URL, env.INTERNAL_SERVICE_TOKEN),
    panelOrigin: panelOrigin.origin,
    redis: { ping: () => redis().ping() },
    queueApplyEvent: (job) => queues().queueApplyEvent(job),
    queueBuildSite: (job) => queues().queueBuildSite(job),
    applyEventQueue: { add: (...args) => queues().applyEvent.add(...args) },
    webhookSecret: env.OUTBOX_WEBHOOK_SECRET,
    assetSigner: createWorkerAssetSigner(env),
    logger: false,
  }

  const [panelApi, storefront] = await Promise.all([
    createFetchApp({ ...options, surface: 'panel' }), createFetchApp({ ...options, surface: 'storefront' }),
  ])

  let roleVerified = false

  return {
    panelHostname: panelOrigin.hostname,
    assets,
    async fetch(request: Request, surface: 'panel' | 'storefront', ctx: ExecutionContext) {
      // Workers closes TCP sockets at the end of their invocation. A connection is never reused by another request.
      const database = createBusinessDatabase(env.BUSINESS_DATABASE_URL, {
        max: 1, connect_timeout: 2, ...(local ? {} : { ssl: 'verify-full' }),
      })
      const clientIp = request.headers.get('CF-Connecting-IP') ?? (local ? '127.0.0.1' : '')
      const current: RequestResources = { database, clientIp: isIP(clientIp) ? clientIp : undefined }
      try {
        if (!roleVerified) {
          await assertBusinessRole(database, 'tm_business_runtime')
          roleVerified = true
        }
        const app = surface === 'panel' ? panelApi : storefront
        return await scope.run(current, () => app.fetch(request))
      } finally {
        ctx.waitUntil((async () => {
          const { queues: activeQueues } = current
          if (activeQueues) await Promise.allSettled([activeQueues.applyEvent.close(), activeQueues.buildSite.close()])
          current.redis?.disconnect()
        })())
      }
    },
  }
}
