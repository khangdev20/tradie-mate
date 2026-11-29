/**
 * Verify Better Auth sessions on the business side (ADR-0006 decision:
 * call the core session API without local JWT/JWKS verification).
 *
 * packages/auth wraps that call. The business service handles HTTP.
 * This contract and its types give the panel, API, and worker a shared session model.
 */

export type SessionRole = 'owner' | 'manager' | 'tradie'

/** Session carries only org_id and role (ADR: "Sessions carry only org_id and role"). */
export type BusinessSession = {
  userId: string
  orgId: string
  role: SessionRole
}

export interface SessionVerifier {
  /**
   * Call the core session API to exchange a cookie or bearer token for a verified session.
   * Return null if invalid.
   */
  verify(request: { cookie?: string; bearer?: string }): Promise<BusinessSession | null>
}

export function requireRole(session: BusinessSession, allowed: SessionRole[]): boolean {
  return allowed.includes(session.role)
}
