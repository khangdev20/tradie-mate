/**
 * Verify Better Auth sessions on the business side (ADR-0006 decision:
 * call the core session API without local JWT/JWKS verification).
 *
 * packages/auth wraps that call. The business service handles HTTP.
 * This contract and its types give the panel, API, and worker a shared session model.
 */

export type SessionRole = 'owner' | 'manager' | 'tradie'

export type BusinessSession = {
  accountId: string
  profileId: string
  orgId: string
  role: SessionRole
  expiresAt: string
}

export type SessionCredential = { kind: 'cookie' | 'bearer'; credential: string }
export type SessionResult =
  | { outcome: 'verified'; session: BusinessSession; profileChanged: boolean }
  | { outcome: 'invalid' | 'forbidden' | 'unavailable' }

export interface SessionVerifier {
  verify(credential: SessionCredential, options: { fresh: boolean }): Promise<SessionResult>
}

export function requireRole(session: BusinessSession, allowed: SessionRole[]): boolean {
  return allowed.includes(session.role)
}
