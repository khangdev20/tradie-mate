import type { CoreEvent, StorefrontSnapshot } from './events'
import type { OrgEntitlements } from './core-client'

/**
 * Queue names and payloads shared by the business API (producer) and business worker
 * (consumer) over BullMQ on BUSINESS_REDIS_URL. The API and worker communicate through
 * Redis and share this contract without importing each other.
 */

export const BUSINESS_QUEUES = {
  applyEvent: 'apply-event',
  buildSite: 'build-site',
} as const

/** apply-event: from /events/core or when the API fetches fresh flags. */
export type ApplyEventJob =
  | { kind: 'core-event'; raw: CoreEvent }
  | { kind: 'snapshot-pull'; snapshot: StorefrontSnapshot }
  | { kind: 'entitlements-pull'; orgId: string; version: number; flags: OrgEntitlements['flags'] }

/** build-site: triggered by a publish or an event that requires rebuilding a live site. */
export type BuildSiteJob = {
  orgId: string
  siteId: string
  versionId: string
  versionNumber: number
}
