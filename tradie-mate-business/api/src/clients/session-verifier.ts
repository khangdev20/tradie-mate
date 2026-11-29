import type { BusinessSession, SessionRole, SessionVerifier } from '@tradiemate/auth'

/**
 * SessionVerifier thật: gọi Better Auth get-session của core bằng cookie (hoặc bearer
 * cho app), map sang { userId, orgId, role } (ADR-0006: business GỌI core, không tự verify JWT).
 *
 * CORE_AUTH_URL trỏ tới nơi Better Auth sống ở core, ví dụ http://localhost:3000/api/auth.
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
  // Core có thể bọc thêm org/role ở cấp cao nhất.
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
      if (!userId || !orgId) return null // chưa đăng nhập hoặc chưa chọn org

      const role = asRole(body.role ?? body.member?.role)
      return { userId, orgId, role }
    },
  }
}
