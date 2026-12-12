type Bucket = { count: number; resetAt: number }

/** Simple in-memory fixed window. Fine for a single API process; Redis can replace later. */
export function createRateLimiter(opts: { limit: number; windowMs: number }) {
  const buckets = new Map<string, Bucket>()

  return {
    check(key: string): { ok: true } | { ok: false; retryAfterSec: number } {
      const now = Date.now()
      const existing = buckets.get(key)
      if (!existing || existing.resetAt <= now) {
        buckets.set(key, { count: 1, resetAt: now + opts.windowMs })
        return { ok: true }
      }
      if (existing.count >= opts.limit) {
        return { ok: false, retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)) }
      }
      existing.count += 1
      return { ok: true }
    },
  }
}
