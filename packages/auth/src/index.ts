/**
 * Kiểm tra session Better Auth phía business (ADR-0006 quyết định đã chốt:
 * business GỌI core session API, không tự verify JWT/JWKS).
 *
 * packages/auth bọc lời gọi đó. Triển khai HTTP thật nằm trong business service;
 * đây là contract + kiểu để panel/api/worker dùng chung một cách hiểu session.
 */

export type SessionRole = 'owner' | 'manager' | 'tradie'

/** Session chỉ mang org_id và role (ADR: "Sessions carry only org_id and role"). */
export type BusinessSession = {
  userId: string
  orgId: string
  role: SessionRole
}

export interface SessionVerifier {
  /**
   * Gọi core session API để đổi cookie/bearer lấy session đã xác thực.
   * Trả null nếu không hợp lệ.
   */
  verify(request: { cookie?: string; bearer?: string }): Promise<BusinessSession | null>
}

export function requireRole(session: BusinessSession, allowed: SessionRole[]): boolean {
  return allowed.includes(session.role)
}
