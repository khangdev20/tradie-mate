import Redis from 'ioredis'
import { assertBusinessRole, db } from '@tradiemate/business-db'
import { buildApp } from './app'
import { createCoreClient } from './clients/core-client'
import { createSessionVerifier } from './clients/session-verifier'
import { createQueues } from './queues'
import { env } from './config/env'
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3'
import type { Readable } from 'node:stream'
import { createStorefrontLimit } from './lib/storefront-rate-limit'
import { createR2AssetSigner } from './lib/asset-signer'

const verifier = createSessionVerifier(env.CORE_API_URL, env.INTERNAL_SERVICE_TOKEN)
const core = createCoreClient(env.CORE_API_URL, env.INTERNAL_SERVICE_TOKEN)
const redis = new Redis(env.BUSINESS_REDIS_URL, { maxRetriesPerRequest: null })

const queues = createQueues(redis)
const limiterRedis = new Redis(env.BUSINESS_REDIS_URL, {
  enableOfflineQueue: false, maxRetriesPerRequest: 0, commandTimeout: 1_500,
})
limiterRedis.on('error', (err) => console.warn('Storefront Redis unavailable', { error: err.name }))
const storage = new S3Client({
  region: 'auto',
  endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
})

const app = buildApp({
  db: db(),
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
  core,
  verifier,
  panelOrigin: new URL(env.PANEL_URL).origin,
  redis,
  queueApplyEvent: queues.queueApplyEvent,
  queueBuildSite: queues.queueBuildSite,
  applyEventQueue: queues.applyEvent,
  webhookSecret: env.OUTBOX_WEBHOOK_SECRET,
  assetSigner: createR2AssetSigner({
    R2_ACCOUNT_ID: env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET: env.R2_BUCKET,
  }),
})

assertBusinessRole(db(), 'tm_business_runtime')
  .then(() => app.listen({ host: '0.0.0.0', port: env.PORT }))
  .catch((error) => {
    app.log.error(error)
    process.exit(1)
  })

async function shutdown(signal: string): Promise<void> {
  app.log.info(`${signal} received, shutting down`)
  try {
    await app.close()
    await queues.applyEvent.close()
    await queues.buildSite.close()
    await redis.quit()
    limiterRedis.disconnect()
  } catch (err) {
    app.log.error(err)
  } finally {
    process.exit(0)
  }
}

process.on('SIGTERM', () => void shutdown('SIGTERM'))
process.on('SIGINT', () => void shutdown('SIGINT'))
