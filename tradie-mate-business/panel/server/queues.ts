import { Queue, type ConnectionOptions } from 'bullmq'
import type Redis from 'ioredis'
import {
  BUSINESS_QUEUES,
  type ApplyEventJob,
  type BuildSiteJob,
} from '@tradiemate/contracts'
import type { QueueApplyEvent } from './plugins/plan'
import type { QueueBuildSite } from './routes/sites'

export type ApplyEventQueue = Queue<ApplyEventJob, unknown, string>
export type BuildSiteQueue = Queue<BuildSiteJob, unknown, string>

/**
 * The API enqueues jobs in BullMQ for the worker, which alone writes the cache.
 * The worker handles apply-event and checks the version before writing.
 */
export function createQueues(redis: Redis) {
  const connection = redis as unknown as ConnectionOptions
  const applyEvent: ApplyEventQueue = new Queue(BUSINESS_QUEUES.applyEvent, { connection })
  const buildSite: BuildSiteQueue = new Queue(BUSINESS_QUEUES.buildSite, { connection })

  const queueApplyEvent: QueueApplyEvent = async ({ orgId, version, flags }) => {
    await applyEvent.add('entitlements-pull', { kind: 'entitlements-pull', orgId, version, flags })
  }

  const queueBuildSite: QueueBuildSite = async (input) => {
    await buildSite.add('build', input, {
      jobId: input.versionId, attempts: 5, backoff: { type: 'exponential', delay: 10_000 },
      removeOnComplete: true,
    })
  }

  return { applyEvent, buildSite, queueApplyEvent, queueBuildSite }
}
