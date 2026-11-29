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
 * API enqueue vào BullMQ; worker consume. API không ghi cache trực tiếp —
 * apply-event đi qua worker và version check của nó.
 */
export function createQueues(redis: Redis) {
  const connection = redis as unknown as ConnectionOptions
  const applyEvent: ApplyEventQueue = new Queue(BUSINESS_QUEUES.applyEvent, { connection })
  const buildSite: BuildSiteQueue = new Queue(BUSINESS_QUEUES.buildSite, { connection })

  const queueApplyEvent: QueueApplyEvent = async ({ orgId, version, flags }) => {
    await applyEvent.add('entitlements-pull', { kind: 'entitlements-pull', orgId, version, flags })
  }

  const queueBuildSite: QueueBuildSite = async (input) => {
    await buildSite.add('build', input)
  }

  return { applyEvent, buildSite, queueApplyEvent, queueBuildSite }
}
