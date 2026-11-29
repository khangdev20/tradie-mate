import { sql } from 'drizzle-orm'
import type { FastifyPluginAsync } from 'fastify'
import type { DB } from '@tradiemate/business-db'
import type Redis from 'ioredis'

export type HealthRouteOptions = { db: DB; redis: Redis }

/**
 * GET /health (ADR-0009 / spec): check PostgreSQL and Redis for the host's health probe.
 * Return 200 if both are healthy, or 503 if either fails, with details for each.
 */
export const healthRoutes: FastifyPluginAsync<HealthRouteOptions> = async (app, { db, redis }) => {
  // A slow component must never stall the host's health check.
  const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T> =>
    Promise.race([
      p,
      new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
    ])

  app.get('/health', async (_request, reply) => {
    const checks: Record<string, 'ok' | 'down'> = { postgres: 'down', redis: 'down' }

    try {
      await withTimeout(db.execute(sql`select 1`), 3000)
      checks.postgres = 'ok'
    } catch {
      checks.postgres = 'down'
    }
    try {
      const pong = await withTimeout(redis.ping(), 3000)
      checks.redis = pong === 'PONG' ? 'ok' : 'down'
    } catch {
      checks.redis = 'down'
    }

    const healthy = checks.postgres === 'ok' && checks.redis === 'ok'
    return reply.code(healthy ? 200 : 503).send({ status: healthy ? 'ok' : 'degraded', checks })
  })
}
