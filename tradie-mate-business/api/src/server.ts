import Redis from 'ioredis'
import { db } from '@tradiemate/business-db'
import { buildApp } from './app'
import { createCoreClient } from './clients/core-client'
import { createSessionVerifier } from './clients/session-verifier'
import { createQueues } from './queues'
import { env } from './config/env'

const verifier = createSessionVerifier(env.CORE_API_URL, env.INTERNAL_SERVICE_TOKEN)
const core = createCoreClient(env.CORE_API_URL, env.INTERNAL_SERVICE_TOKEN)
const redis = new Redis(env.BUSINESS_REDIS_URL, { maxRetriesPerRequest: null })

const queues = createQueues(redis)

const app = buildApp({
  db: db(),
  core,
  verifier,
  panelOrigin: new URL(env.PANEL_URL).origin,
  redis,
  queueApplyEvent: queues.queueApplyEvent,
  queueBuildSite: queues.queueBuildSite,
  applyEventQueue: queues.applyEvent,
  webhookSecret: env.OUTBOX_WEBHOOK_SECRET,
})

app
  .listen({ host: '0.0.0.0', port: env.PORT })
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
  } catch (err) {
    app.log.error(err)
  } finally {
    process.exit(0)
  }
}

process.on('SIGTERM', () => void shutdown('SIGTERM'))
process.on('SIGINT', () => void shutdown('SIGINT'))
