import { env } from '../config/env'

const FALLBACK_WEB_URL = 'https://tradiemate.com.au'

/** Customer-facing live tracking link on the public website (ADR-0055). */
export function trackingUrlFor(token: string): string {
  return new URL(`/track/${encodeURIComponent(token)}`, env.WEB_APP_URL || FALLBACK_WEB_URL).href
}

/** The tracking link for a job row, or null when it has no live (unexpired) token. */
export function activeTrackingUrl(
  job: { trackingToken: string | null; trackingTokenExpiresAt: Date | string | null },
  now = new Date(),
): string | null {
  if (!job.trackingToken) return null
  if (job.trackingTokenExpiresAt && new Date(job.trackingTokenExpiresAt) <= now) return null
  return trackingUrlFor(job.trackingToken)
}
