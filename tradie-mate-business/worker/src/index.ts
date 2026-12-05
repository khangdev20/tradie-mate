import { Queue, Worker, type ConnectionOptions } from 'bullmq'
import IORedis from 'ioredis'
import { assertBusinessRole, db } from '@tradiemate/business-db'
import { BUSINESS_QUEUES, type ApplyEventJob, type BuildSiteJob } from '@tradiemate/contracts'
import { env } from './config/env'
import { createCoreClient } from './core-client'
import { applyEvent } from './jobs/apply-event'
import { buildSite } from './jobs/build-site'
import { reconcile, requeueBuilds, type ReconcileProgress } from './jobs/reconcile'
import { r2Client } from './r2'

const connection = new IORedis(env.BUSINESS_REDIS_URL, { maxRetriesPerRequest: null }) as unknown as ConnectionOptions
const database = db()
const startup = assertBusinessRole(database, 'tm_business_worker')
startup.catch((error) => {
  console.error(error)
  process.exit(1)
})
const core = createCoreClient(env.CORE_API_URL, env.INTERNAL_SERVICE_TOKEN)
const s3 = r2Client()
const buildQueue = new Queue<BuildSiteJob>(BUSINESS_QUEUES.buildSite, { connection })
async function enqueueBuild(input: BuildSiteJob) {
  await buildQueue.add('build', input, {
    jobId: input.versionId, attempts: 5, backoff: { type: 'exponential', delay: 10_000 },
    removeOnComplete: true,
  })
}

// apply-event: write to event_inbox idempotently and upsert the cache by version.
const applyEventWorker = new Worker<ApplyEventJob>(
  BUSINESS_QUEUES.applyEvent,
  async (job) => { await startup; return applyEvent(database, job.data, enqueueBuild) },
  { connection, settings: { backoffStrategy: (attempts) => Math.min(10_000 * 2 ** (attempts - 1), 5 * 60_000) } },
)

// build-site: build with Astro and upload to R2. Concurrency of 1 allows one build at a time.
const buildSiteWorker = new Worker<BuildSiteJob>(
  BUSINESS_QUEUES.buildSite,
  async (job) => { await startup; return buildSite(database, s3, job.data) },
  { connection, concurrency: 1 },
)

// Reconcile at 3 am Brisbane time and recover durable build requests every minute.
const scheduleQueue = new Queue('business-schedule', { connection })
const scheduleWorker = new Worker(
  'business-schedule',
  async (job) => {
    await startup
    if (job.name === 'reconcile') {
      const progress = typeof job.progress === 'object' ? job.progress as ReconcileProgress : undefined
      return reconcile(database, core, enqueueBuild, { progress, save: (value) => job.updateProgress(value) })
    }
    if (job.name === 'requeue-builds') return requeueBuilds(database, enqueueBuild)
  },
  { connection },
)

async function registerSchedules(): Promise<void> {
  await scheduleQueue.add('reconcile', {}, {
    repeat: { pattern: '0 3 * * *', tz: 'Australia/Brisbane' },
    jobId: 'reconcile-daily',
    attempts: 4, backoff: { type: 'exponential', delay: 60_000 },
  })
  await scheduleQueue.add('requeue-builds', {}, {
    repeat: { every: 60_000 },
    jobId: 'requeue-builds',
  })
}

for (const worker of [applyEventWorker, buildSiteWorker, scheduleWorker]) {
  worker.on('failed', (job, err) => {
    const attempts = job?.opts.attempts ?? 1
    if (job && job.attemptsMade >= attempts) console.error('Business job exhausted retries', {
      queue: worker.name, jobId: job.id, error: err.name,
    })
  })
}

startup.then(registerSchedules).catch((err) => {
  console.error('Failed to register schedules:', err)
})

console.info('Business worker started: apply-event, build-site, schedules')

async function shutdown(signal: string): Promise<void> {
  console.info(`${signal} received, closing worker`)
  await Promise.allSettled([
    applyEventWorker.close(),
    buildSiteWorker.close(),
    buildQueue.close(),
    scheduleWorker.close(),
    scheduleQueue.close(),
  ])
  process.exit(0)
}
process.on('SIGTERM', () => void shutdown('SIGTERM'))
process.on('SIGINT', () => void shutdown('SIGINT'))
