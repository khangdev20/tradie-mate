import { eq } from 'drizzle-orm'
import type { FastifyPluginAsync } from 'fastify'
import fp from 'fastify-plugin'
import type { DB } from '@tradiemate/business-db'
import { entitlementsCache } from '@tradiemate/business-db/schema'
import type { CoreApiClient, OrgEntitlements } from '@tradiemate/contracts'
import { coreUnreachable, planRequired, templateRequired } from '../errors'

/** Cache quá tuổi này thì coi là stale và phải pull lại khi publish. */
const STALE_MS = 60 * 60 * 1000 // 1 giờ, khớp cache-sweep của worker

export type QueueApplyEvent = (input: {
  orgId: string
  version: number
  flags: OrgEntitlements['flags']
}) => Promise<void>

export type PlanPluginOptions = {
  db: DB
  core: CoreApiClient
  /** Worker là nơi duy nhất ghi cache; api pull xong thì queue để worker ghi. */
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

  /** Lấy flags cho request thường: cache nếu có, không ép tươi. */
  async function getFlags(orgId: string): Promise<Flags> {
    const cached = await readCache(orgId)
    return cached?.flags ?? {}
  }

  /**
   * Lấy flags tươi cho publish: nếu cache thiếu hoặc stale thì pull core.
   * Core không trả lời + không có cache dùng được → CORE_UNREACHABLE.
   * Pull xong queue apply-event để worker ghi cache qua version check.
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
      if (cached) return cached.flags // stale nhưng còn hơn chặn; publish dùng getFreshFlags sẽ tự xử ở dưới
      throw coreUnreachable(err instanceof Error ? err.message : undefined)
    }
  }

  app.decorate('requirePlan', async (orgId: string, flag: string): Promise<Flags> => {
    const flags = await getFlags(orgId)
    if (!flagOn(flags, flag)) throw planRequired(flag)
    return flags
  })

  /**
   * Publish: lấy flags TƯƠI, kiểm website, và nếu template trả phí thì kiểm template:<id>.
   * Cache stale + core không trả lời → CORE_UNREACHABLE (không để publish lọt).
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
