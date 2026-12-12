import { eq } from 'drizzle-orm'
import type { FastifyPluginAsync } from 'fastify'
import fp from 'fastify-plugin'
import type { DB } from '@tradiemate/business-db'
import { entitlementsCache } from '@tradiemate/business-db/schema'
import type { CoreApiClient, OrgEntitlements } from '@tradiemate/contracts'
import { coreUnreachable, planRequired, templateRequired } from '../errors'

/** Cache entries older than this are stale and must be refreshed before publishing. */
const STALE_MS = 60 * 60 * 1000 // 1 hour, matching the worker's cache-sweep

export type QueueApplyEvent = (input: {
  orgId: string
  version: number
  flags: OrgEntitlements['flags']
}) => Promise<void>

export type PlanPluginOptions = {
  db: DB
  core: CoreApiClient
  /** Only the worker writes the cache. The API queues a write after fetching flags. */
  queueApplyEvent?: QueueApplyEvent
}

type Flags = OrgEntitlements['flags']

function flagOn(flags: Flags, key: string): boolean {
  const v = flags[key]
  return v === true || (typeof v === 'number' && v > 0)
}

const plugin: FastifyPluginAsync<PlanPluginOptions> = async (app, opts) => {
  const { db, core, queueApplyEvent } = opts

  async function readCache(orgId: string): Promise<{ flags: Flags; fetchedAt: Date } | null> {
    const [row] = await db
      .select({ flags: entitlementsCache.flags, fetchedAt: entitlementsCache.fetchedAt })
      .from(entitlementsCache)
      .where(eq(entitlementsCache.orgId, orgId))
      .limit(1)
    return row ?? null
  }

  /** For regular requests, use cached flags when available without forcing a refresh. */
  async function getFlags(orgId: string): Promise<Flags> {
    const cached = await readCache(orgId)
    return cached?.flags ?? {}
  }

  /**
   * Publishing requires fresh flags. Fetch from core if the cache is missing or stale.
   * If core is unreachable and the cache is unusable, return CORE_UNREACHABLE.
   * After fetching, queue apply-event so the worker can check the version and write the cache.
   */
  async function getFreshFlags(orgId: string): Promise<Flags> {
    const cached = await readCache(orgId)
    const fresh = cached && Date.now() - cached.fetchedAt.getTime() < STALE_MS
    if (fresh) return cached.flags

    try {
      const ent = await core.getOrgEntitlements(orgId)
      if (queueApplyEvent) {
        await queueApplyEvent({ orgId, version: ent.version, flags: ent.flags })
      }
      return ent.flags
    } catch (err) {
      if (cached) return cached.flags // Use stale flags here to keep regular requests working. Publishing uses getFreshFlags below.
      throw coreUnreachable(err instanceof Error ? err.message : undefined)
    }
  }

  app.decorate('requirePlan', async (orgId: string, flag: string): Promise<Flags> => {
    const flags = await getFlags(orgId)
    if (!flagOn(flags, flag)) throw planRequired(flag)
    return flags
  })

  /**
   * To publish, fetch fresh flags and check website plus template:<id> for paid templates.
   * Return CORE_UNREACHABLE and block publishing if the cache is stale and core is unreachable.
   */
  app.decorate(
    'requirePublishPlan',
    async (orgId: string, templateId: string, templateTier: 'free' | 'paid'): Promise<Flags> => {
      const cached = await readCache(orgId)
      const fresh = cached && Date.now() - cached.fetchedAt.getTime() < STALE_MS
      let flags: Flags
      if (fresh) {
        flags = cached.flags
      } else {
        try {
          const ent = await core.getOrgEntitlements(orgId)
          if (queueApplyEvent) await queueApplyEvent({ orgId, version: ent.version, flags: ent.flags })
          flags = ent.flags
        } catch (err) {
          throw coreUnreachable(err instanceof Error ? err.message : undefined)
        }
      }
      if (!flagOn(flags, 'website')) throw planRequired('website')
      if (templateTier === 'paid' && !flagOn(flags, `template:${templateId}`)) {
        throw templateRequired(templateId)
      }
      return flags
    },
  )

  app.decorate('planFlagOn', (flags: Flags, key: string) => flagOn(flags, key))
  app.decorate('getFreshFlags', getFreshFlags)
}

declare module 'fastify' {
  interface FastifyInstance {
    requirePlan(orgId: string, flag: string): Promise<Flags>
    requirePublishPlan(orgId: string, templateId: string, tier: 'free' | 'paid'): Promise<Flags>
    getFreshFlags(orgId: string): Promise<Flags>
    planFlagOn(flags: Flags, key: string): boolean
  }
}

export const planPlugin = fp(plugin, { name: 'plan', dependencies: [] })
