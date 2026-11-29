import type { BusinessSession, SessionRole, SessionVerifier } from '@tradiemate/auth'

/**
 * SessionVerifier implementation: call core's Better Auth get-session with a cookie (or a bearer token
 * for the app) and map to { userId, orgId, role } (ADR-0006 delegates JWT verification to core).
 *
 * CORE_AUTH_URL points to core's Better Auth endpoint, e.g. http://localhost:3000/api/auth.
 */

const ROLES: SessionRole[] = ['owner', 'manager', 'tradie']

function asRole(value: unknown): SessionRole {
  return typeof value === 'string' && (ROLES as string[]).includes(value)
    ? (value as SessionRole)
    : 'tradie'
}

type GetSessionResponse = {
  session?: {
    userId?: string
    activeOrganizationId?: string
    [k: string]: unknown
  } | null
  user?: { id?: string; [k: string]: unknown } | null
  // Core may also include org and role at the top level.
  orgId?: string
  organizationId?: string
  role?: string
  member?: { organizationId?: string; role?: string } | null
}

export function createSessionVerifier(coreAuthUrl: string): SessionVerifier {
  const base = coreAuthUrl.replace(/\/$/, '')

  return {
    async verify(request): Promise<BusinessSession | null> {
      const headers: Record<string, string> = { accept: 'application/json' }
      if (request.cookie) headers.cookie = request.cookie
      if (request.bearer) headers.authorization = `Bearer ${request.bearer}`
      if (!request.cookie && !request.bearer) return null

      let res: Response
      try {
        res = await fetch(`${base}/get-session`, { headers })
      } catch {
        return null
      }
      if (!res.ok) return null

      let body: GetSessionResponse | null
      try {
        body = (await res.json()) as GetSessionResponse
      } catch {
        return null
      }
      if (!body) return null

      const userId = body.user?.id ?? body.session?.userId
      const orgId =
        body.orgId ??
        body.organizationId ??
        body.member?.organizationId ??
        body.session?.activeOrganizationId
      if (!userId || !orgId) return null // signed out or no org selected

      const role = asRole(body.role ?? body.member?.role)
      return { userId, orgId, role }
    },
  }
}
