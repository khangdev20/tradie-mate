import { createHash } from 'node:crypto'
import type { BusinessSession, SessionResult, SessionVerifier } from '@tradiemate/auth'
import { z } from 'zod'

const MAX_CACHE_ENTRIES = 1024
const READ_TTL_MS = 30_000
const CORE_TIMEOUT_MS = 5_000

const responseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    accountId: z.string().uuid(),
    profileId: z.string().uuid(),
    orgId: z.string().uuid(),
    role: z.enum(['owner', 'manager', 'tradie']),
    expiresAt: z.string().datetime(),
  }),
})

type Entry = { validUntil: number; session?: BusinessSession }

export function createSessionVerifier(coreApiUrl: string, serviceToken: string): SessionVerifier {
  const endpoint = `${coreApiUrl.replace(/\/$/, '')}/internal/sessions/resolve`
  const cache = new Map<string, Entry>()

  return {
    async verify(input, { fresh }): Promise<SessionResult> {
      const key = `${input.kind}:${createHash('sha256').update(input.credential).digest('hex')}`
      const now = Date.now()
      const previous = cache.get(key)
      if (!fresh && previous?.session && now < previous.validUntil) {
        return { outcome: 'verified', session: previous.session, profileChanged: false }
      }

      const lookup: Entry = { validUntil: now + READ_TTL_MS }
      cache.delete(key)
      cache.set(key, lookup)
      if (cache.size > MAX_CACHE_ENTRIES) {
        const oldest = cache.keys().next().value
        if (oldest !== undefined) cache.delete(oldest)
      }

      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { authorization: `Bearer ${serviceToken}`, 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify(input),
          redirect: 'manual',
          signal: AbortSignal.timeout(CORE_TIMEOUT_MS),
        })
        if (!response.ok) {
          const error = await response.json().catch(() => null)
          // A bad Core service token or an IP denial is a deployment issue, not a signed-out user.
          const code = error?.error?.code
          if (response.status === 401 && code === 'UNAUTHORIZED' && error.error.reason !== 'INVALID_SERVICE_TOKEN' &&
              error.error.message !== 'Invalid service token.') return { outcome: 'invalid' }
          if (response.status === 403 && ['PROFILE_ENDED', 'ACCOUNT_INACTIVE'].includes(code)) return { outcome: 'forbidden' }
          return { outcome: 'unavailable' }
        }
        const result = responseSchema.safeParse(await response.json())
        if (!result.success) return { outcome: 'unavailable' }
        const session = result.data.data
        const expires = Date.parse(session.expiresAt)
        if (!Number.isFinite(expires) || expires <= Date.now()) return { outcome: 'invalid' }
        const profileChanged = response.headers.get('x-profile-changed') === '1'
        if (!profileChanged) {
          lookup.validUntil = Math.min(lookup.validUntil, expires)
          lookup.session = session
        }
        return { outcome: 'verified', session, profileChanged }
      } catch {
        return { outcome: 'unavailable' }
      } finally {
        if (!lookup.session && cache.get(key) === lookup) cache.delete(key)
      }
    },
  }
}
