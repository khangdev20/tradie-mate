import type { CoreEvent } from './events'
import type { OrgEntitlements } from './core-client'

/**
 * Tên queue + payload dùng chung giữa business API (enqueue) và business worker
 * (consume), qua BullMQ trên BUSINESS_REDIS_URL. API và worker nối nhau bằng
 * Redis, không import lẫn nhau — contract này là điểm chung.
 */

export const BUSINESS_QUEUES = {
  applyEvent: 'apply-event',
  buildSite: 'build-site',
} as const

/** apply-event: từ /events/core, hoặc từ API khi pull flags tươi. */
export type ApplyEventJob =
  | { kind: 'core-event'; raw: CoreEvent }
  | { kind: 'entitlements-pull'; orgId: string; version: number; flags: OrgEntitlements['flags'] }

/** build-site: publish hoặc một event làm site live cần rebuild. */
export type BuildSiteJob = {
  orgId: string
  siteId: string
  versionId: string
  versionNumber: number
}
