/**
 * Browser paths outside Better Auth that the official web app calls with the session
 * cookie (ADR-0056, web sign-up wizard). Entries ending in "/" match a path prefix;
 * other entries match the exact path. Keep this list short: every entry is a route that
 * accepts credentialed cross-origin requests from `authWebOrigins`.
 */
export const CREDENTIALED_WEB_PATHS = [
  '/api/v1/onboarding/',
  '/api/v1/documents/upload',
  '/api/v1/earnings/connect-onboarding',
] as const

export type CorsMode = 'browser-auth' | 'credentialed-web' | 'public'

/** Picks the CORS policy for a raw request URL (path plus optional query string). */
export function corsModeForUrl(url: string): CorsMode {
  const path = url.split(/[?#]/, 1)[0] ?? ''
  if (path.startsWith('/api/auth/')) return 'browser-auth'
  const credentialed = CREDENTIALED_WEB_PATHS.some((entry) =>
    entry.endsWith('/') ? path.startsWith(entry) && path.length > entry.length : path === entry,
  )
  return credentialed ? 'credentialed-web' : 'public'
}

export interface CorsPolicy {
  origin: string | string[]
  credentials?: boolean
  methods?: string[]
  allowedHeaders?: string[]
  exposedHeaders?: string[]
}

/** CORS options for `@fastify/cors`'s delegator. Only listed web origins get credentials. */
export function corsOptionsForUrl(url: string, webOrigins: string[]): CorsPolicy {
  switch (corsModeForUrl(url)) {
    case 'browser-auth':
      return { origin: webOrigins, credentials: true, methods: ['GET', 'POST', 'OPTIONS'], exposedHeaders: ['Retry-After'] }
    case 'credentialed-web':
      return {
        origin: webOrigins,
        credentials: true,
        methods: ['GET', 'POST', 'OPTIONS'],
        allowedHeaders: ['Content-Type'],
        exposedHeaders: ['Retry-After'],
      }
    default:
      return { origin: '*' }
  }
}
