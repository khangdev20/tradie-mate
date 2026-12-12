import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { assertBusinessRole, db } from '@tradiemate/business-db'
import Redis from 'ioredis'
import type { Readable } from 'node:stream'
import { buildApp, type BuildAppOptions } from './app'
import { createCoreClient } from './clients/core-client'
import { createSessionVerifier } from './clients/session-verifier'
import { env } from './config/env'
import { createR2AssetSigner } from './lib/asset-signer'
import { createStorefrontLimit } from './lib/storefront-rate-limit'
import { createQueues } from './queues'

export async function createBusinessRuntime() {
  const database = db()
  await assertBusinessRole(database, 'tm_business_runtime')

  const redis = new Redis(env.BUSINESS_REDIS_URL, { maxRetriesPerRequest: null })
  const queues = createQueues(redis)
  const limiterRedis = new Redis(env.BUSINESS_REDIS_URL, {
    enableOfflineQueue: false, maxRetriesPerRequest: 0, commandTimeout: 1_500,
  })
  limiterRedis.on('error', (error) => console.warn('Storefront Redis unavailable', { error: error.name }))

  const storage = new S3Client({
    region: 'auto',
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
  })

  const panelOrigin = new URL(env.PANEL_URL)
  const options: BuildAppOptions = {
    db: database,
    trustedProxies: env.BUSINESS_TRUSTED_PROXIES,
    platformSuffix: env.BUSINESS_PLATFORM_SUFFIX,
    publicLimit: createStorefrontLimit(limiterRedis, env.STOREFRONT_RATE_SECRET),
    async readPublishedObject(key) {
      try {
        const object = await storage.send(new GetObjectCommand({ Bucket: env.R2_BUCKET, Key: key }), {
          abortSignal: AbortSignal.timeout(5_000),
        })
        if (!object.Body) return null
        return { body: object.Body as Readable, contentType: object.ContentType ?? 'application/octet-stream' }
      } catch (error) {
        if (error instanceof Error && error.name === 'NoSuchKey') return null
        throw error
      }
    },
    core: createCoreClient(env.CORE_API_URL, env.INTERNAL_SERVICE_TOKEN),
    verifier: createSessionVerifier(env.CORE_API_URL, env.INTERNAL_SERVICE_TOKEN),
    panelOrigin: panelOrigin.origin,
    redis,
    queueApplyEvent: queues.queueApplyEvent,
    queueBuildSite: queues.queueBuildSite,
    applyEventQueue: queues.applyEvent,
    webhookSecret: env.OUTBOX_WEBHOOK_SECRET,
    assetSigner: createR2AssetSigner(env),
  }

  const panelApi = buildApp({ ...options, surface: 'panel' })
  const storefront = buildApp({ ...options, surface: 'storefront' })

  async function close() {
    try {
      await Promise.all([panelApi.close(), storefront.close()])
    } finally {
      await Promise.allSettled([queues.applyEvent.close(), queues.buildSite.close()])
      redis.disconnect()
      limiterRedis.disconnect()
      storage.destroy()
    }
  }

  try {
    await Promise.all([panelApi.ready(), storefront.ready()])
  } catch (error) {
    await close()
    throw error
  }

  return { panelApi, storefront, panelHostname: panelOrigin.hostname, trustedProxies: env.BUSINESS_TRUSTED_PROXIES, close }
}
