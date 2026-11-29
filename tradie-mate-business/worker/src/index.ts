import { Queue, Worker, type ConnectionOptions } from 'bullmq'
import IORedis from 'ioredis'
import { db } from '@tradiemate/business-db'
import { BUSINESS_QUEUES, type ApplyEventJob, type BuildSiteJob } from '@tradiemate/contracts'
import { env } from './config/env'
import { createCoreClient } from './core-client'
import { applyEvent } from './jobs/apply-event'
import { buildSite } from './jobs/build-site'
import { cacheSweep, reconcile } from './jobs/reconcile'
import { r2Client } from './r2'

const connection = new IORedis(env.BUSINESS_REDIS_URL, { maxRetriesPerRequest: null }) as unknown as ConnectionOptions
const database = db()
const core = createCoreClient(env.CORE_API_URL, env.INTERNAL_SERVICE_TOKEN)
const s3 = r2Client()

// apply-event: ghi event_inbox idempotent + upsert cache theo version.
const applyEventWorker = new Worker<ApplyEventJob>(
  BUSINESS_QUEUES.applyEvent,
  async (job) => applyEvent(database, job.data),
  { connection, settings: { backoffStrategy: (attempts) => Math.min(10_000 * 2 ** (attempts - 1), 5 * 60_000) } },
)

// build-site: Astro build → R2. concurrency 1 = một build tại một thời điểm.
const buildSiteWorker = new Worker<BuildSiteJob>(
  BUSINESS_QUEUES.buildSite,
  async (job) => buildSite(database, s3, job.data),
  { connection, concurrency: 1 },
)

// Lịch lặp: reconcile 3am Brisbane, cache-sweep mỗi giờ. Dùng một queue nội bộ.
const scheduleQueue = new Queue('business-schedule', { connection })
const scheduleWorker = new Worker(
  'business-schedule',
  async (job) => {
    if (job.name === 'reconcile') return reconcile(database, core)
    if (job.name === 'cache-sweep') return cacheSweep(database)
  },
  { connection },
)

async function registerSchedules(): Promise<void> {
  await scheduleQueue.add('reconcile', {}, {
    repeat: { pattern: '0 3 * * *', tz: 'Australia/Brisbane' },
    jobId: 'reconcile-daily',
  })
  await scheduleQueue.add('cache-sweep', {}, {
    repeat: { pattern: '0 * * * *' },
    jobId: 'cache-sweep-hourly',
  })
}

registerSchedules().catch((err) => {
  console.error('Failed to register schedules:', err)
})

console.info('Business worker started: apply-event, build-site, schedules')

async function shutdown(signal: string): Promise<void> {
  console.info(`${signal} received, closing worker`)
  await Promise.allSettled([
    applyEventWorker.close(),
    buildSiteWorker.close(),
    scheduleWorker.close(),
    scheduleQueue.close(),
  ])
  process.exit(0)
}
process.on('SIGTERM', () => void shutdown('SIGTERM'))
process.on('SIGINT', () => void shutdown('SIGINT'))
