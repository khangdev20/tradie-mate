import { createHmac } from 'node:crypto'
import type Redis from 'ioredis'

export type PublicLimit = (kind: 'enquiry' | 'track', siteId: string, ip: string) => Promise<number>

const increment = `
  local count = redis.call('INCR', KEYS[1])
  if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
  if count <= tonumber(ARGV[2]) then return 0 end
  return math.max(1, math.ceil(redis.call('PTTL', KEYS[1]) / 1000))
`

export function createStorefrontLimit(redis: Redis, secret: string): PublicLimit {
  return async (kind, siteId, ip) => {
    const canonical = ip.toLowerCase().replace(/^::ffff:(?=\d+\.)/, '')
    const hash = createHmac('sha256', secret).update(canonical).digest('hex')
    const seconds = await redis.eval(increment, 1, `storefront-rate:${kind}:${siteId}:${hash}`, 3_600_000, kind === 'enquiry' ? 5 : 120)
    if (typeof seconds !== 'number') throw new Error('Unexpected Redis rate limit response')
    return seconds
  }
}
